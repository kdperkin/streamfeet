import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { config, isDemo } from "@/lib/config";
import { paypalConnectEnabled, paypalConnectUrl } from "@/lib/paypal-payouts";

/** Creator taps Connect PayPal: off to PayPal to sign in, then back to ./callback. */
export async function GET() {
  if (isDemo || !paypalConnectEnabled()) return NextResponse.redirect(new URL("/settings/payouts?payout=off", config.siteUrl));
  const me = await getMe();
  if (me?.role !== "model") return NextResponse.redirect(new URL("/login?next=/settings/payouts", config.siteUrl));
  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(paypalConnectUrl(state));
  // Ties the answer to this browser and account, so nobody can attach their PayPal to someone else's earnings.
  res.cookies.set("sf_pp_state", `${state}.${me.id}`, { httpOnly: true, secure: config.siteUrl.startsWith("https"), sameSite: "lax", maxAge: 900, path: "/api/paypal/connect" });
  return res;
}
