import { NextResponse } from "next/server";
import { isDemo, liveEnabled, recordingEnabled } from "@/lib/config";
import { paymentsEnabled } from "@/lib/payments";
import { nowPaymentsEnabled } from "@/lib/nowpayments";
import { paypalEnabled } from "@/lib/paypal";
import { paypalPayoutsEnabled } from "@/lib/paypal-payouts";
import { serverKeyWorks } from "@/lib/setup";

export const dynamic = "force-dynamic";

/** Setup check: says which parts are switched on. Only true/false, never the values. */
export async function GET() {
  return NextResponse.json({
    demo: isDemo,
    database: !isDemo,
    serverKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    serverKeyWorks: await serverKeyWorks(),
    adminEmailSet: !!process.env.ADMIN_EMAILS,
    siteUrl: !!process.env.NEXT_PUBLIC_SITE_URL,
    live: liveEnabled,
    liveRecording: recordingEnabled,
    paypal: !isDemo && paypalEnabled(),
    paypalPayouts: !isDemo && paypalPayoutsEnabled(),
    crypto: !isDemo && nowPaymentsEnabled(),
    card: paymentsEnabled(),
  });
}
