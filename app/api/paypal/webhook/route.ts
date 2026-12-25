import { NextResponse } from "next/server";
import { fulfillPayPal, reverseSale } from "@/lib/fulfill";
import { endRenewals, revokePro, syncPayPalPro } from "@/lib/creator-pro";
import { recordPayoutStatus, syncPayoutItem } from "@/lib/paypal-payouts";
import { cancelPayPalSubscription, decodeItem, paypalEnabled, paypalRef, subscriptionOfSale, verifyPayPalWebhook } from "@/lib/paypal";

/**
 * PayPal developer dashboard → your app → Webhooks → https://YOUR-SITE/api/paypal/webhook
 * Events: PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.REFUNDED, PAYMENT.CAPTURE.REVERSED
 * Creator Pro: BILLING.SUBSCRIPTION.ACTIVATED / CANCELLED / SUSPENDED / EXPIRED, PAYMENT.SALE.COMPLETED / REFUNDED / REVERSED
 * Creator payouts: PAYMENT.PAYOUTS-ITEM.* (all of them) and PAYMENT.PAYOUTSBATCH.DENIED
 * Copy the webhook's ID into PAYPAL_WEBHOOK_ID. Unverified calls are rejected.
 */
export async function POST(req: Request) {
  if (!paypalEnabled()) return NextResponse.json({ error: "PayPal not set up" }, { status: 404 });
  const event = await req.json().catch(() => null);
  if (!event || !(await verifyPayPalWebhook(req, event))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const r = event.resource ?? {};

  if (event.event_type === "PAYMENT.CAPTURE.COMPLETED") {
    await fulfillPayPal({ captureId: r.id, item: decodeItem(r.custom_id), status: r.status,
      currency: r.amount?.currency_code, cents: Math.round(Number(r.amount?.value) * 100) });
  }
  if (event.event_type === "PAYMENT.CAPTURE.REFUNDED" || event.event_type === "PAYMENT.CAPTURE.REVERSED") {
    // Resource is the refund; its "up" link points at the original capture.
    const up: string | undefined = r.links?.find((l: any) => l.rel === "up")?.href;
    const captureId = up?.split("/").pop() || r.id;
    if (captureId) await reverseSale(paypalRef(captureId));
  }

  // Creator payouts: our payout id travels as sender_batch_id. An error here answers 500, so PayPal retries.
  if (event.event_type?.startsWith("PAYMENT.PAYOUTS-ITEM."))
    await syncPayoutItem(String(r.payout_item_id));
  if (event.event_type === "PAYMENT.PAYOUTSBATCH.DENIED")
    await recordPayoutStatus(r.batch_header?.sender_batch_header?.sender_batch_id, "DENIED", r.batch_header?.payout_batch_id ?? null);

  // Creator Pro: a monthly payment or a status change. The subscription is always re-read from PayPal.
  if (event.event_type === "BILLING.SUBSCRIPTION.ACTIVATED") await syncPayPalPro(String(r.id));
  if (event.event_type === "PAYMENT.SALE.COMPLETED" && r.billing_agreement_id) await syncPayPalPro(String(r.billing_agreement_id));
  if (["BILLING.SUBSCRIPTION.CANCELLED", "BILLING.SUBSCRIPTION.SUSPENDED", "BILLING.SUBSCRIPTION.EXPIRED"].includes(event.event_type))
    await endRenewals("paypal", String(r.id));
  if (event.event_type === "PAYMENT.SALE.REFUNDED" || event.event_type === "PAYMENT.SALE.REVERSED") {
    const sub = r.billing_agreement_id ?? (await subscriptionOfSale(String(r.sale_id ?? r.id)));
    if (sub && (await revokePro("paypal", sub))) await cancelPayPalSubscription(sub); // and stop billing them
  }
  return NextResponse.json({ ok: true });
}
