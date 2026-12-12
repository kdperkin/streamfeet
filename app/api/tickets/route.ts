import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { ccbillCheckoutUrl, paymentsEnabled } from "@/lib/payments";
import { createPayPalOrder, paypalEnabled } from "@/lib/paypal";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/**
 * Pay to join a paid live. Model keeps 80%. The ticket also unlocks that live's 7-day replay.
 * POST { streamId, method: "wallet" }  -> instant, from wallet balance
 * POST { streamId, method: "card" }    -> CCBill checkout URL; webhook grants the ticket
 * POST { streamId, method: "paypal" }  -> PayPal checkout URL; return/webhook grants the ticket
 */
export async function POST(req: Request) {
  const { streamId, method } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (method === "wallet") {
    const sb = await supabaseServer();
    const { error } = await sb.rpc("buy_ticket_with_wallet", { p_stream: streamId });
    if (error) return NextResponse.json({ error: error.message === "insufficient balance" ? "Not enough in your wallet" : error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  const paypal = method === "paypal";
  if (paypal ? !paypalEnabled() : !paymentsEnabled())
    return NextResponse.json({ error: paypal ? "PayPal isn't set up yet" : "Card payments aren't set up yet" }, { status: 400 });
  const { data: s } = await supabaseAdmin().from("streams").select("id, access, price_cents, status").eq("id", streamId).single();
  if (!s || s.access !== "paid") return NextResponse.json({ error: "Not a paid live" }, { status: 400 });
  if (paypal) {
    try {
      const url = await createPayPalOrder({ kind: "ticket", userId: me.id, ref: s.id, cents: s.price_cents }, `/live/${s.id}`);
      return NextResponse.json({ url });
    } catch (e) {
      console.error("ticket paypal", e);
      return NextResponse.json({ error: "Couldn't start PayPal checkout. Try again." }, { status: 502 });
    }
  }
  return NextResponse.json({ url: ccbillCheckoutUrl(s.price_cents, { kind: "ticket", stream_id: s.id, user_id: me.id }) });
}
