import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { ccbillCheckoutUrl, paymentsEnabled } from "@/lib/payments";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * POST { photoId }      -> buy a photo
 * POST { topupCents }   -> add coins to wallet for live gifts
 * Returns a CCBill FlexForms URL; the CCBill webhook grants the purchase/coins.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (isDemo || !paymentsEnabled()) return NextResponse.json({ demo: true, unlocked: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  if (body.photoId) {
    const { data: photo } = await supabaseAdmin().from("photos").select("id, price_cents")
      .eq("id", body.photoId).eq("status", "approved").single();
    if (!photo) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ url: ccbillCheckoutUrl(photo.price_cents, { kind: "photo", photo_id: photo.id, user_id: me.id }) });
  }
  const cents = Number(body.topupCents);
  if ([1000, 2500, 5000, 10000, 25000].includes(cents))
    return NextResponse.json({ url: ccbillCheckoutUrl(cents, { kind: "topup", cents: String(cents), user_id: me.id }) });
  return NextResponse.json({ error: "Bad request" }, { status: 400 });
}
