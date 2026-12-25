import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { paymentsEnabled } from "@/lib/payments";
import { nowPaymentsEnabled } from "@/lib/nowpayments";
import { paypalEnabled } from "@/lib/paypal";
import { paypalConnectEnabled } from "@/lib/paypal-payouts";

/** GET -> which checkout buttons to show. Never returns keys, only on/off. */
export async function GET() {
  return NextResponse.json({ demo: isDemo, card: paymentsEnabled(), paypal: !isDemo && paypalEnabled(),
    crypto: !isDemo && nowPaymentsEnabled(), paypalConnect: !isDemo && paypalConnectEnabled() });
}
