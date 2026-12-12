import { NextResponse } from "next/server";
import { fulfillPhoto, fulfillTicket, fulfillTopup, reverseSale } from "@/lib/fulfill";
import { fromCcbill } from "@/lib/payments";

/**
 * CCBill Admin → Account Info → Webhooks → https://YOUR-SITE/api/ccbill/webhook  (JSON or form-encoded)
 * Handles NewSaleSuccess (photo purchase / coin top-up / live ticket) and Refund/Chargeback/Void (revokes).
 * Granting + revoking is shared with PayPal in lib/fulfill.ts.
 */
export async function POST(req: Request) {
  if (!fromCcbill(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const event = new URL(req.url).searchParams.get("eventType");
  const ct = req.headers.get("content-type") ?? "";
  const body: Record<string, string> = ct.includes("json")
    ? await req.json() : Object.fromEntries(new URLSearchParams(await req.text()));
  const x = (k: string) => body[`X-${k}`] ?? body[`x-${k}`] ?? body[k] ?? "";
  const txn = body.transactionId ?? body.subscriptionId ?? "";

  if (event === "NewSaleSuccess") {
    if (x("kind") === "photo") await fulfillPhoto(x("user_id"), x("photo_id"), txn);
    if (x("kind") === "ticket") await fulfillTicket(x("stream_id"), x("user_id"), txn, "ccbill");
    if (x("kind") === "topup") await fulfillTopup(x("user_id"), Number(x("cents")), txn);
  }
  if (event === "Refund" || event === "Chargeback" || event === "Void") await reverseSale(txn);
  return NextResponse.json({ ok: true });
}
