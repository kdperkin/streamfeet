import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { paymentsEnabled } from "@/lib/payments";
import { paypalEnabled } from "@/lib/paypal";

/** GET -> which checkout buttons to show. Never returns keys, only on/off. */
export async function GET() {
  return NextResponse.json({ demo: isDemo, card: paymentsEnabled(), paypal: !isDemo && paypalEnabled() });
}
