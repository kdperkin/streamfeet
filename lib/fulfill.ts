// Grants what a fan paid for, whichever processor took the money (CCBill or PayPal).
// Every function is idempotent on `ref` (the processor's transaction id), so webhook retries are safe.
// Server only: uses the service-role client.
import { config } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

export type Via = "ccbill" | "paypal";
const modelShare = (cents: number) => Math.floor(cents * (1 - config.platformFeePercent / 100));

/** Photo unlock. `paidCents` (when known) must cover the photo's price. */
export async function fulfillPhoto(userId: string, photoId: string, ref: string, paidCents?: number) {
  const db = supabaseAdmin();
  const { data: photo } = await db.from("photos").select("id, model_id, price_cents").eq("id", photoId).single();
  if (!photo) return false;
  if (paidCents !== undefined && paidCents < photo.price_cents) return false;
  const { data: existing } = await db.from("purchases").select("id").eq("buyer_id", userId).eq("photo_id", photo.id).maybeSingle();
  if (existing) return true; // already unlocked (retry, or bought twice)
  const { data: p } = await db.from("purchases").insert({ buyer_id: userId, photo_id: photo.id,
    amount_cents: photo.price_cents, processor_txn_id: ref }).select("id").single();
  if (p) await db.from("earnings").insert({ model_id: photo.model_id, source: "photo", source_id: p.id, amount_cents: modelShare(photo.price_cents) });
  return !!p;
}

/** Wallet top-up. */
export async function fulfillTopup(userId: string, cents: number, ref: string) {
  const { error } = await supabaseAdmin().rpc("credit_wallet", { p_user: userId, p_cents: cents, p_ref: ref });
  return !error;
}

/** Paid live ticket (also unlocks the 7-day replay). `paidCents` (when known) must cover the price. */
export async function fulfillTicket(streamId: string, userId: string, ref: string, via: Via, paidCents?: number) {
  const db = supabaseAdmin();
  if (paidCents !== undefined) {
    const { data: s } = await db.from("streams").select("price_cents").eq("id", streamId).single();
    if (!s || paidCents < (s.price_cents ?? 0)) return false;
  }
  const { error } = await db.rpc("grant_ticket", { p_stream: streamId, p_user: userId, p_ref: ref, p_via: via });
  return !error;
}

/** Refund / chargeback / reversal: revoke access and take the model's share back. */
export async function reverseSale(ref: string) {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const { data: pur } = await db.from("purchases").select("id, amount_cents, photos(model_id)").eq("processor_txn_id", ref).maybeSingle();
  if (pur) {
    const modelId = (pur as any).photos?.model_id;
    if (modelId) await db.from("earnings").insert({ model_id: modelId, source: "chargeback", source_id: pur.id,
      amount_cents: -modelShare(pur.amount_cents), available_at: now });
    await db.from("purchases").delete().eq("id", pur.id);
  }
  const { data: t } = await db.from("stream_tickets").select("stream_id, user_id, amount_cents, streams(model_id)").eq("ref", ref).maybeSingle();
  if (t) {
    const modelId = (t as any).streams?.model_id;
    if (modelId) await db.from("earnings").insert({ model_id: modelId, source: "chargeback", source_id: t.stream_id,
      amount_cents: -modelShare(t.amount_cents), available_at: now });
    await db.from("stream_tickets").delete().eq("stream_id", t.stream_id).eq("user_id", t.user_id);
  }
  await db.rpc("reverse_topup", { p_ref: ref });
}

/** Grants a completed PayPal capture. Checks the money PayPal reports, not what the browser says. */
export async function fulfillPayPal(c: { captureId: string; item: { kind: string; userId: string; ref: string; cents: number } | null;
  cents: number; currency: string; status: string }) {
  const i = c.item;
  if (!i || c.status !== "COMPLETED" || c.currency !== "USD" || c.cents < i.cents) return false;
  const ref = `paypal:${c.captureId}`;
  if (i.kind === "topup") return fulfillTopup(i.userId, i.cents, ref);
  if (i.kind === "photo") return fulfillPhoto(i.userId, i.ref, ref, c.cents);
  if (i.kind === "ticket") return fulfillTicket(i.ref, i.userId, ref, "paypal", c.cents);
  return false;
}
