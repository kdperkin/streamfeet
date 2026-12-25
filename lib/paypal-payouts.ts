// Sending creators their earnings through PayPal. Docs:
//   https://developer.paypal.com/docs/payouts/standard/integrate-api
//   https://developer.paypal.com/log-in/build  ("Log in with PayPal", used for Connect PayPal)
import { config } from "@/lib/config";
import { paypalApi, paypalEnabled, paypalMode, pp } from "@/lib/paypal";
import { isEmail } from "@/lib/payout-methods";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Test mode must never mark real earnings as paid. */
const safeMode = () => paypalMode() === "live" || process.env.VERCEL_ENV !== "production";
/** Off until PayPal has approved Payouts for the business account. Until then the CEO pays by hand and taps Mark paid. */
export const paypalPayoutsEnabled = () => paypalEnabled() && process.env.PAYPAL_PAYOUTS === "on" && safeMode();
/** Off until PayPal has approved "Log in with PayPal". Until then creators type their PayPal email. */
export const paypalConnectEnabled = () => paypalEnabled() && process.env.PAYPAL_CONNECT === "on" && safeMode();

// ---------- Connect PayPal ----------
const redirectUri = () => `${config.siteUrl.replace(/\/$/, "")}/api/paypal/connect/callback`;

export function paypalConnectUrl(state: string) {
  const host = paypalMode() === "live" ? "https://www.paypal.com" : "https://www.sandbox.paypal.com";
  return `${host}/connect?${new URLSearchParams({ flowEntry: "static", client_id: process.env.PAYPAL_CLIENT_ID!, response_type: "code",
    scope: "openid https://uri.paypal.com/services/paypalattributes", redirect_uri: redirectUri(), state })}`;
}

/** Swaps the one-time code for the creator's PayPal account ID. Their PayPal login is never seen or stored. */
export async function paypalAccountFromCode(code: string): Promise<string | null> {
  const basic = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const t = await fetch(`${paypalApi()}/v1/oauth2/token`, { method: "POST", cache: "no-store",
    headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code }).toString() });
  if (!t.ok) throw new Error(`PayPal connect failed (${t.status})`);
  const { access_token } = await t.json();
  const u = await fetch(`${paypalApi()}/v1/identity/oauth2/userinfo?schema=paypalv1.1`, { cache: "no-store", headers: { authorization: `Bearer ${access_token}` } });
  if (!u.ok) throw new Error(`PayPal account lookup failed (${u.status})`);
  const { payer_id } = await u.json();
  return /^[A-Z0-9]{8,20}$/i.test(payer_id ?? "") ? payer_id : null;
}

// ---------- Sending ----------
const FAILED = ["FAILED", "RETURNED", "BLOCKED", "REFUNDED", "REVERSED", "CANCELED", "DENIED"];
const isUuid = (s: unknown): s is string => /^[0-9a-f-]{36}$/i.test(String(s ?? ""));

/** Records PayPal's status for one payout. UNCLAIMED, ONHOLD and PENDING stay "sending": the money may still arrive. */
export async function recordPayoutStatus(payoutId: string, status: string, ref: string | null) {
  if (!isUuid(payoutId)) return;
  const paid = status === "SUCCESS";
  if (!paid && !FAILED.includes(status)) return;
  const { error } = await supabaseAdmin().rpc("finish_paypal_payout", { p_id: payoutId, p_paid: paid, p_ref: ref ? `paypal:${ref}` : null });
  if (error) throw new Error(error.message);
}

/** A webhook only tells us which payment changed. The status itself is read back from PayPal. */
export async function syncPayoutItem(itemId: string) {
  if (!/^[A-Z0-9]{5,40}$/i.test(itemId)) return;
  const { ok, status, body } = await pp(`/v1/payments/payouts-item/${itemId}`, { method: "GET" });
  if (!ok) throw new Error(`PayPal payout item lookup failed (${status})`);
  await recordPayoutStatus(body.payout_item?.sender_item_id, String(body.transaction_status), body.payout_batch_id ?? null);
}

/** Asks PayPal how a batch is doing (each batch holds exactly one payout). */
async function syncBatch(payoutId: string, batchId: string): Promise<string> {
  const { ok, status, body } = await pp(`/v1/payments/payouts/${encodeURIComponent(batchId)}`, { method: "GET" });
  if (!ok) throw new Error(`PayPal payout lookup failed (${status})`);
  const batch = String(body.batch_header?.batch_status ?? "");
  const item = body.items?.[0];
  const state = ["DENIED", "CANCELED"].includes(batch) ? batch : String(item?.transaction_status ?? batch);
  await recordPayoutStatus(payoutId, state, batchId);
  return state;
}

const MESSAGE: Record<string, string> = { SUCCESS: "Paid ✓", UNCLAIMED: "Sent. Waiting for the creator to accept it in PayPal.", ONHOLD: "PayPal is holding this payment for review." };
const say = (s: string) => MESSAGE[s] ?? (FAILED.includes(s) ? "PayPal couldn't pay this. The money is back in the creator's balance." : "Sent. PayPal is processing it.");

export type SendResult = { ok: boolean; message: string };

/**
 * Sends one approved withdrawal, or checks on one already sent. Safe to press twice:
 * the row is claimed first, and the payout id is PayPal's sender_batch_id, which PayPal refuses to pay twice.
 */
export async function sendPayPalPayout(payoutId: string): Promise<SendResult> {
  if (!isUuid(payoutId)) return { ok: false, message: "Payout not found" };
  const db = supabaseAdmin();
  const { data: p } = await db.from("payouts").select("*, profiles(is_banned)").eq("id", payoutId).eq("method", "paypal").maybeSingle();
  if (!p) return { ok: false, message: "Payout not found" };
  const known = String(p.processor_ref ?? "").replace(/^paypal:/, "");
  if (p.status === "sending" && known) return { ok: true, message: say(await syncBatch(p.id, known)) };
  if (p.status !== "requested" && p.status !== "sending") return { ok: true, message: `Already ${p.status}` };
  if (p.profiles?.is_banned) return { ok: false, message: "This creator is banned. Nothing was sent." };

  const retry = p.status === "sending"; // an earlier try got no clear answer from PayPal
  if (!retry) {
    const { data: claimed, error } = await db.from("payouts").update({ status: "sending" }).eq("id", p.id).eq("status", "requested").select("id");
    if (error) return { ok: false, message: "Couldn't start the payout. Nothing was sent." };
    if (!claimed?.length) return { ok: false, message: "This payout is already being sent" };
  }
  let res: Awaited<ReturnType<typeof pp>>;
  try {
    res = await pp("/v1/payments/payouts", { method: "POST", body: JSON.stringify({
      sender_batch_header: { sender_batch_id: p.id, email_subject: "You got paid by Streamfeet", email_message: "Your Streamfeet earnings are here." },
      items: [{ recipient_type: isEmail(p.destination) ? "EMAIL" : "PAYPAL_ID", receiver: p.destination, sender_item_id: p.id,
        note: "Streamfeet earnings", amount: { currency: "USD", value: (p.amount_cents / 100).toFixed(2) } }],
    }) });
  } catch (e) {
    console.error("paypal payout", p.id, e);
    return { ok: false, message: "No clear answer from PayPal. Press Check status in a minute; it won't pay twice." };
  }
  // A repeat of a batch PayPal already has comes back as an error with a link to the original.
  const link = res.body?.links?.map((l: any) => String(l.href)).find((h: string) => /\/payouts\/[^/]+$/.test(h));
  const batchId: string | undefined = res.body?.batch_header?.payout_batch_id ?? link?.split("/").pop();
  if (batchId) {
    await db.from("payouts").update({ processor_ref: `paypal:${batchId}` }).eq("id", p.id).eq("status", "sending");
    return { ok: true, message: "Sent. PayPal is processing it." };
  }
  console.error("paypal payout refused", p.id, res.status, res.body?.name);
  if (!retry && res.status >= 400 && res.status < 500) { // a clear "no" on the first try: nothing left the account
    await db.from("payouts").update({ status: "requested" }).eq("id", p.id).eq("status", "sending");
    const why: Record<string, string> = { INSUFFICIENT_FUNDS: "Your PayPal balance is too low.", AUTHORIZATION_ERROR: "PayPal hasn't switched on Payouts for your account yet.",
      NOT_AUTHORIZED: "PayPal hasn't switched on Payouts for your account yet." };
    return { ok: false, message: `${why[res.body?.name] ?? "PayPal refused this payout."} Nothing was sent.` };
  }
  return { ok: false, message: "No clear answer from PayPal. Look for this payout in your PayPal activity before doing anything else." };
}
