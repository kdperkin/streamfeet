import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { fromCcbill } from "@/lib/payments";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * CCBill Admin → Account Info → Webhooks → https://YOUR-SITE/api/ccbill/webhook  (JSON or form-encoded)
 * Handles NewSaleSuccess (photo purchase / coin top-up) and Refund/Chargeback (revokes).
 */
export async function POST(req: Request) {
  if (!fromCcbill(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const event = new URL(req.url).searchParams.get("eventType");
  const ct = req.headers.get("content-type") ?? "";
  const body: Record<string, string> = ct.includes("json")
    ? await req.json() : Object.fromEntries(new URLSearchParams(await req.text()));
  const x = (k: string) => body[`X-${k}`] ?? body[`x-${k}`] ?? body[k] ?? "";
  const txn = body.transactionId ?? body.subscriptionId ?? "";
  const db = supabaseAdmin();

  if (event === "NewSaleSuccess") {
    if (x("kind") === "photo") {
      const { data: photo } = await db.from("photos").select("id, model_id, price_cents").eq("id", x("photo_id")).single();
      if (photo) {
        const { data: p } = await db.from("purchases").upsert({ buyer_id: x("user_id"), photo_id: photo.id,
          amount_cents: photo.price_cents, processor_txn_id: txn }, { onConflict: "buyer_id,photo_id" }).select("id").single();
        if (p) await db.from("earnings").insert({ model_id: photo.model_id, source: "photo", source_id: p.id,
          amount_cents: Math.floor(photo.price_cents * (1 - config.platformFeePercent / 100)) });
      }
    }
    if (x("kind") === "ticket") {
      await db.rpc("grant_ticket", { p_stream: x("stream_id"), p_user: x("user_id"), p_ref: txn });
    }
    if (x("kind") === "topup") {
      // Idempotent: CCBill may retry the same webhook
      await db.rpc("credit_wallet", { p_user: x("user_id"), p_cents: Number(x("cents")), p_ref: txn });
    }
  }
  if (event === "Refund" || event === "Chargeback" || event === "Void") {
    // Photo sale reversed: revoke access and take the model's share back from their balance
    const { data: pur } = await db.from("purchases").select("id, amount_cents, photos(model_id)").eq("processor_txn_id", txn).maybeSingle();
    if (pur) {
      const modelId = (pur as any).photos?.model_id;
      if (modelId) await db.from("earnings").insert({ model_id: modelId, source: "chargeback", source_id: pur.id,
        amount_cents: -Math.floor(pur.amount_cents * (1 - config.platformFeePercent / 100)), available_at: new Date().toISOString() });
      await db.from("purchases").delete().eq("id", pur.id);
    }
    // Wallet top-up reversed
    await db.rpc("reverse_topup", { p_ref: txn });
  }
  return NextResponse.json({ ok: true });
}
