import { NextResponse } from "next/server";
import { fulfillTopup } from "@/lib/fulfill";
import { getCryptoPayment, nowPaymentsEnabled, validIpn } from "@/lib/nowpayments";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * NOWPayments calls this on every status change (the address is sent with each invoice).
 * Coins are credited only when a payment is "finished", once per top-up, for the amount saved at checkout.
 * Any failure answers 500 so NOWPayments tries again.
 */
export async function POST(req: Request) {
  if (!nowPaymentsEnabled()) return NextResponse.json({ error: "Crypto not set up" }, { status: 404 });
  const ipn = await req.json().catch(() => null);
  if (!ipn || !validIpn(ipn, req.headers.get("x-nowpayments-sig"))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const ignore = () => NextResponse.json({ ok: true });
  // A second deposit to an old address isn't a new top-up. It shows in the NOWPayments dashboard for a manual refund.
  if (!ipn.payment_id || ipn.parent_payment_id) return ignore();
  try {
    const p = await getCryptoPayment(String(ipn.payment_id));
    if (p.parentId || !/^[0-9a-f-]{36}$/i.test(p.orderId)) return ignore();
    const db = supabaseAdmin();
    const { data: t, error } = await db.from("crypto_topups").select("*").eq("id", p.orderId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!t) return ignore();
    const ref = `nowpayments:${t.id}`;
    const credited = t.status === "finished";
    // Once one payment has filled this top-up, other attempts on the same invoice can't change it.
    if (credited && t.payment_id !== p.id) return ignore();

    if (p.status === "finished") {
      if (p.currency !== "usd" || p.priceCents < t.cents) { console.error("nowpayments: amount doesn't match", t.id, p); return ignore(); }
      if (!(await fulfillTopup(t.user_id, t.cents, ref))) throw new Error("couldn't credit wallet");
    }
    if (p.status === "refunded" && credited) {
      const { error: e } = await db.rpc("reverse_topup", { p_ref: ref });
      if (e) throw new Error(e.message);
    }
    const { error: e } = await db.from("crypto_topups").update({ status: p.status, payment_id: p.id, updated_at: new Date().toISOString() }).eq("id", t.id);
    if (e) throw new Error(e.message);
  } catch (e) {
    console.error("nowpayments webhook", e);
    return NextResponse.json({ error: "try again" }, { status: 500 });
  }
  return ignore();
}
