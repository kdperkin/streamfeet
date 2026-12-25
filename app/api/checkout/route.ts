import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { ccbillCheckoutUrl, paymentsEnabled } from "@/lib/payments";
import { createCryptoInvoice, nowPaymentsEnabled } from "@/lib/nowpayments";
import { createPayPalOrder, paypalEnabled } from "@/lib/paypal";
import { supabaseAdmin } from "@/lib/supabase/server";

const TOPUPS = [1000, 2500, 5000, 10000, 25000];

/**
 * POST { photoId, provider? }      -> buy a photo
 * POST { topupCents, provider? }   -> add coins to wallet for live gifts
 * provider: "ccbill" (default, card), "paypal", or "crypto" (NOWPayments, coins only).
 * Returns a checkout URL; the processor's webhook (or PayPal return) grants the purchase/coins.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const paypal = body.provider === "paypal", crypto = body.provider === "crypto";
  if (isDemo) return NextResponse.json({ demo: true, unlocked: true });
  // Everyone signs in before buying anything.
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (paypal && !paypalEnabled()) return NextResponse.json({ error: "PayPal isn't set up yet" }, { status: 400 });
  if (crypto && !nowPaymentsEnabled()) return NextResponse.json({ error: "Crypto isn't set up yet" }, { status: 400 });
  if (crypto && body.photoId) return NextResponse.json({ error: "Load coins with crypto first, then unlock with coins" }, { status: 400 });
  if (!paypal && !crypto && !paymentsEnabled()) return NextResponse.json({ error: "Card payments aren't set up yet" }, { status: 400 });

  try {
    if (body.photoId) {
      const { data: photo } = await supabaseAdmin().from("photos").select("id, price_cents")
        .eq("id", body.photoId).eq("status", "approved").single();
      if (!photo) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const url = paypal
        ? await createPayPalOrder({ kind: "photo", userId: me.id, ref: photo.id, cents: photo.price_cents }, "/")
        : ccbillCheckoutUrl(photo.price_cents, { kind: "photo", photo_id: photo.id, user_id: me.id });
      return NextResponse.json({ url });
    }
    const cents = Number(body.topupCents);
    if (TOPUPS.includes(cents)) {
      if (crypto) {
        const { data: t, error } = await supabaseAdmin().from("crypto_topups").insert({ user_id: me.id, cents }).select("id").single();
        if (error) throw new Error(error.message);
        return NextResponse.json({ url: await createCryptoInvoice(t.id, cents) });
      }
      const url = paypal
        ? await createPayPalOrder({ kind: "topup", userId: me.id, ref: "wallet", cents }, "/wallet")
        : ccbillCheckoutUrl(cents, { kind: "topup", cents: String(cents), user_id: me.id });
      return NextResponse.json({ url });
    }
  } catch (e) {
    console.error("checkout", e);
    return NextResponse.json({ error: "Couldn't start checkout. Try again." }, { status: 502 });
  }
  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}
