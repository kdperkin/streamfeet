// Creator Pro: monthly subscription that raises a creator's post + storage limits (migration 0011).
// Server only: subscriptions are written with the service-role client after the processor confirms payment.
import { cancelPayPalSubscription, createPayPalPlan, getPayPalSubscription, paypalMode } from "@/lib/paypal";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function proPlan() {
  const { data, error } = await supabaseAdmin().from("creator_plans").select("*").eq("id", "pro").single();
  if (error || !data) throw new Error(`Creator Pro plan not readable: ${error?.message ?? "missing"}`);
  return data as { price_cents: number; paypal_plan_key: string | null; paypal_plan_id: string | null };
}

/** PayPal bills against a "plan". One is created per mode + price, then remembered. */
export async function paypalPlanId(): Promise<{ planId: string; cents: number }> {
  const plan = await proPlan();
  const cents = plan.price_cents;
  const key = `${paypalMode()}:${cents}`;
  if (plan.paypal_plan_key === key && plan.paypal_plan_id) return { planId: plan.paypal_plan_id, cents };
  const planId = await createPayPalPlan(cents);
  const { error } = await supabaseAdmin().from("creator_plans").update({ paypal_plan_key: key, paypal_plan_id: planId }).eq("id", "pro");
  if (error) throw new Error(error.message);
  return { planId, cents };
}

/** Starts or renews Pro. False = this creator already has a different subscription running. */
export async function activatePro(userId: string, provider: "ccbill" | "paypal", subId: string, cents: number, periodEnd: Date) {
  const { data, error } = await supabaseAdmin().rpc("set_creator_pro",
    { p_user: userId, p_provider: provider, p_sub: subId, p_price: cents, p_end: periodEnd.toISOString() });
  if (error) throw new Error(error.message); // webhook answers 500, so the processor retries
  return data === true;
}

async function setStatus(provider: "ccbill" | "paypal", subId: string, from: string[], status: "cancelled" | "revoked") {
  const { data, error } = await supabaseAdmin().from("creator_subscriptions").update({ status, updated_at: new Date().toISOString() })
    .eq("provider", provider).eq("provider_sub_id", subId).in("status", from).select("user_id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}
/** No more renewals. Pro stays on until the paid month ends. */
export const endRenewals = (provider: "ccbill" | "paypal", subId: string) => setStatus(provider, subId, ["active"], "cancelled");
/** Refund or chargeback: Pro stops now. Posts are never deleted. */
export const revokePro = (provider: "ccbill" | "paypal", subId: string) => setStatus(provider, subId, ["active", "cancelled"], "revoked");

/** Reads the subscription from PayPal (never trusts the browser) and copies its state here. */
export async function syncPayPalPro(subId: string): Promise<"active" | "ended" | "pending"> {
  const sub = await getPayPalSubscription(subId);
  if (!sub) return "pending";
  if (sub.status === "ACTIVE" && sub.userId && sub.nextBilling) {
    if (await activatePro(sub.userId, "paypal", subId, sub.cents, sub.nextBilling)) return "active";
    await cancelPayPalSubscription(subId); // already Pro through another subscription: don't bill twice
    return "ended";
  }
  if (["CANCELLED", "SUSPENDED", "EXPIRED"].includes(sub.status)) { await endRenewals("paypal", subId); return "ended"; }
  return "pending";
}

const cents = (v?: string) => Math.round(Number(v) * 100);
/** CCBill dates have no time ("2026-01-24"): count the whole day. */
const ccbillEnd = (d?: string) => /^\d{4}-\d{2}-\d{2}/.test(d ?? "") ? new Date(`${d!.slice(0, 10)}T23:59:59Z`) : new Date(Date.now() + 30 * 86400000);

/** First CCBill payment. Checks what CCBill billed, because pass-through values can be edited in the checkout link. */
export async function startCcbillPro(userId: string, body: Record<string, string>) {
  const { price_cents } = await proPlan();
  const paid = cents(body.subscriptionInitialPrice ?? body.billedInitialPrice), renews = cents(body.subscriptionRecurringPrice ?? body.billedRecurringPrice);
  if (!userId || !body.subscriptionId || !(paid >= price_cents && renews >= price_cents)) {
    console.error("creator pro: CCBill sale doesn't match the plan", { sub: body.subscriptionId, paid, renews });
    return;
  }
  if (!(await activatePro(userId, "ccbill", body.subscriptionId, renews, ccbillEnd(body.nextRenewalDate))))
    console.error("creator pro: creator already has another subscription, cancel and refund in CCBill", body.subscriptionId);
}

/** Monthly CCBill payment. Other CCBill subscriptions (none today) are ignored. */
export async function renewCcbillPro(body: Record<string, string>) {
  const { data: s, error } = await supabaseAdmin().from("creator_subscriptions").select("user_id, price_cents")
    .eq("provider", "ccbill").eq("provider_sub_id", body.subscriptionId ?? "").maybeSingle();
  if (error) throw new Error(error.message);
  if (s) await activatePro(s.user_id, "ccbill", body.subscriptionId, s.price_cents, ccbillEnd(body.nextRenewalDate));
}
