import { NextResponse } from "next/server";
import { fulfillPhoto, fulfillTicket, fulfillTopup, reverseSale } from "@/lib/fulfill";
import { endRenewals, renewCcbillPro, revokePro, startCcbillPro } from "@/lib/creator-pro";
import { ccbillPaidCents, fromCcbill } from "@/lib/payments";

/**
 * CCBill Admin → Account Info → Webhooks → https://YOUR-SITE/api/ccbill/webhook  (JSON or form-encoded)
 * Handles NewSaleSuccess (photo purchase / coin top-up / live ticket) and Refund/Chargeback/Void (revokes).
 * Creator Pro also uses RenewalSuccess, Cancellation and Expiration.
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
    const paid = ccbillPaidCents(body); // from CCBill, not from the link
    if (!paid && x("kind") !== "pro") console.error("ccbill: sale without a billed price, nothing granted", txn);
    if (x("kind") === "photo") await fulfillPhoto(x("user_id"), x("photo_id"), txn, paid);
    if (x("kind") === "ticket") await fulfillTicket(x("stream_id"), x("user_id"), txn, "ccbill", paid);
    if (x("kind") === "topup" && paid) await fulfillTopup(x("user_id"), paid, txn);
    if (x("kind") === "pro") await startCcbillPro(x("user_id"), body);
  }
  if (event === "RenewalSuccess") await renewCcbillPro(body);
  if ((event === "Cancellation" || event === "Expiration") && body.subscriptionId) await endRenewals("ccbill", body.subscriptionId);
  if (event === "Refund" || event === "Chargeback" || event === "Void") {
    await reverseSale(txn);
    if (body.subscriptionId) await revokePro("ccbill", body.subscriptionId);
  }
  return NextResponse.json({ ok: true });
}
