import { NextResponse } from "next/server";
import { adminAccess } from "@/lib/admin-access";
import { isDemo } from "@/lib/config";
import { paypalPayoutsEnabled, sendPayPalPayout } from "@/lib/paypal-payouts";

/** POST { id } -> sends one PayPal withdrawal, or checks one already sent. CEO only. */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, message: "Demo mode: nothing was sent." });
  if (!(await adminAccess()).ok) return NextResponse.json({ ok: false, message: "Admins only" }, { status: 403 });
  if (!paypalPayoutsEnabled()) return NextResponse.json({ ok: false, message: "PayPal payouts aren't switched on yet" }, { status: 400 });
  const { id } = await req.json().catch(() => ({}));
  try {
    return NextResponse.json(await sendPayPalPayout(id));
  } catch (e) {
    console.error("payout send", e);
    return NextResponse.json({ ok: false, message: "Couldn't reach PayPal. Try again in a minute; it won't pay twice." }, { status: 502 });
  }
}
