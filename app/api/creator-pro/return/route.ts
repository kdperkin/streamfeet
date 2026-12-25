import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { syncPayPalPro } from "@/lib/creator-pro";
import { paypalEnabled } from "@/lib/paypal";

/** PayPal sends the creator here after they approve: ?subscription_id=I-... We ask PayPal for the real status. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const go = (s: string) => NextResponse.redirect(new URL(`/creator-pro?paypal=${s}`, config.siteUrl || u.origin));
  if (!paypalEnabled()) return go("failed");
  try {
    const r = await syncPayPalPro(u.searchParams.get("subscription_id") ?? "");
    return go(r === "active" ? "success" : r === "pending" ? "pending" : "failed");
  } catch (e) {
    console.error("creator pro return", e);
    return go("pending");
  }
}
