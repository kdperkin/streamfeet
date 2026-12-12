import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { fulfillPayPal } from "@/lib/fulfill";
import { capturePayPalOrder, paypalEnabled } from "@/lib/paypal";

/**
 * PayPal sends the fan here after they approve: /api/paypal/return?token=ORDER_ID&back=/wallet
 * We capture the order server-side, grant what was bought, then send the fan back with ?paypal=success|failed.
 * The webhook (PAYMENT.CAPTURE.COMPLETED) grants it too if the fan closes the tab first; both are idempotent.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const raw = u.searchParams.get("back") ?? "/wallet";
  const back = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/wallet";
  const go = (status: string) =>
    NextResponse.redirect(new URL(`${back}${back.includes("?") ? "&" : "?"}paypal=${status}`, config.siteUrl || u.origin));
  const orderId = u.searchParams.get("token") ?? "";
  if (!paypalEnabled() || !orderId) return go("failed");
  try {
    const cap = await capturePayPalOrder(orderId);
    if (cap && (await fulfillPayPal(cap))) return go("success");
    if (cap?.status === "PENDING") return go("pending");
  } catch (e) {
    console.error("paypal return", e);
  }
  return go("failed");
}
