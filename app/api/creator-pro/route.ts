import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { endRenewals, paypalPlanId, proPlan, syncPayPalPro } from "@/lib/creator-pro";
import { ccbillSubscribeUrl, paymentsEnabled } from "@/lib/payments";
import { cancelPayPalSubscription, createPayPalSubscription, paypalEnabled } from "@/lib/paypal";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { DEMO_PLAN } from "@/lib/demo-data";

const readPlan = async () => (await supabaseServer()).rpc("my_creator_plan");

/** GET -> the signed-in creator's plan, limits and how much is used. */
export async function GET() {
  if (isDemo) return NextResponse.json(DEMO_PLAN);
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (me.role === "buyer") return NextResponse.json({ error: "Creator Pro is for creators" }, { status: 403 });
  let { data, error } = await readPlan();
  if (error) { console.error("creator plan", error.message); return NextResponse.json({ error: "Couldn't load your plan" }, { status: 500 }); }
  // Renewal date passed and no webhook yet: ask PayPal directly.
  if (data.status === "active" && data.provider === "paypal" && new Date(data.periodEnd) < new Date() && paypalEnabled()) {
    try {
      const { data: s } = await supabaseAdmin().from("creator_subscriptions").select("provider_sub_id").eq("user_id", me.id).maybeSingle();
      if (s) { await syncPayPalPro(s.provider_sub_id); data = (await readPlan()).data ?? data; }
    } catch (e) { console.error("creator pro sync", e); }
  }
  return NextResponse.json(data);
}

/** POST { provider: "ccbill" | "paypal" } -> checkout URL for the monthly subscription. */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ demo: true });
  const { provider } = await req.json().catch(() => ({}));
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (me.role !== "model") return NextResponse.json({ error: "Creator Pro is for creators" }, { status: 403 });
  const paypal = provider === "paypal";
  if (paypal ? !paypalEnabled() : !paymentsEnabled())
    return NextResponse.json({ error: paypal ? "PayPal isn't set up yet" : "Card payments aren't set up yet" }, { status: 400 });
  try {
    const { data, error } = await readPlan();
    if (error) throw new Error(error.message);
    if (data.pro) return NextResponse.json({ error: data.status === "cancelled"
      ? `You still have Creator Pro until ${new Date(data.periodEnd).toLocaleDateString("en-US")}. You can subscribe again after that.`
      : "You already have Creator Pro" }, { status: 409 });
    if (paypal) {
      const { planId, cents } = await paypalPlanId();
      return NextResponse.json({ url: await createPayPalSubscription(planId, me.id, cents) });
    }
    return NextResponse.json({ url: ccbillSubscribeUrl((await proPlan()).price_cents, { kind: "pro", user_id: me.id }) });
  } catch (e) {
    console.error("creator pro checkout", e);
    return NextResponse.json({ error: "Couldn't start checkout. Try again." }, { status: 502 });
  }
}

/** DELETE -> stop renewing. Pro stays on until the paid month ends. */
export async function DELETE() {
  if (isDemo) return NextResponse.json({ demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  try {
    const { data: s, error } = await supabaseAdmin().from("creator_subscriptions").select("provider, provider_sub_id, status").eq("user_id", me.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (s?.status !== "active") return NextResponse.json({ error: "No active subscription" }, { status: 400 });
    // CCBill cancels on its own support page; its webhook then tells us.
    if (s.provider === "ccbill") return NextResponse.json({ url: "https://support.ccbill.com/" });
    if (!(await cancelPayPalSubscription(s.provider_sub_id))) throw new Error("PayPal refused the cancel");
    await endRenewals("paypal", s.provider_sub_id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("creator pro cancel", e);
    return NextResponse.json({ error: "Couldn't cancel right now. Try again, or cancel it in your PayPal account." }, { status: 502 });
  }
}
