import { NextResponse } from "next/server";
import { fulfillPayPal, reverseSale } from "@/lib/fulfill";
import { decodeItem, paypalEnabled, paypalRef, verifyPayPalWebhook } from "@/lib/paypal";

/**
 * PayPal developer dashboard → your app → Webhooks → https://YOUR-SITE/api/paypal/webhook
 * Events: PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.REFUNDED, PAYMENT.CAPTURE.REVERSED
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
  return NextResponse.json({ ok: true });
}
