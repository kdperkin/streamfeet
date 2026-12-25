"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import StorageMeter, { fmtBytes, fmtHours } from "@/components/StorageMeter";
import { signInToBuy } from "@/lib/signin";
import { money, type CreatorPlan } from "@/lib/types";
import { usePayMethods } from "@/lib/usePayMethods";

const RETURNED: Record<string, string> = {
  success: "Payment received. Welcome to Creator Pro!", pending: "PayPal is still confirming your payment. Check back in a minute.",
  cancelled: "PayPal checkout cancelled. You weren't charged.", failed: "The subscription didn't start. Check your PayPal account before trying again.",
};
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });

/** Creator Pro: what's used, what Pro adds, subscribe and cancel. */
export default function CreatorPro() {
  const [plan, setPlan] = useState<CreatorPlan | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const pay = usePayMethods();

  const load = async () => {
    const r = await fetch("/api/creator-pro");
    if (r.status === 401) return signInToBuy();
    const j = await r.json();
    if (j.error) setErr(j.error); else setPlan(j);
  };
  useEffect(() => { load(); setMsg(RETURNED[new URLSearchParams(location.search).get("paypal") ?? ""] ?? ""); }, []);

  const send = async (method: "POST" | "DELETE", provider?: string) => {
    setBusy(true); setMsg("");
    try {
      const j = await fetch("/api/creator-pro", { method, headers: { "content-type": "application/json" }, body: provider && JSON.stringify({ provider }) }).then((r) => r.json());
      if (j.url) { location.href = j.url; return; }
      if (j.demo) setMsg("Demo mode: nothing was charged.");
      else if (j.error) setMsg(j.error);
      else { setConfirm(false); setMsg("Cancelled. You won't be charged again."); await load(); }
    } catch { setMsg("Something went wrong. Try again."); }
    setBusy(false);
  };

  if (err) return <div className="page"><h1>Creator Pro</h1><p>{err}</p><Link href="/creator" className="cta">Back to studio</Link></div>;
  if (!plan) return <div className="page"><p className="muted">Loading…</p></div>;
  const price = money(plan.proPriceCents);
  const off = !pay.demo && !pay.card && !pay.paypal;

  return (
    <div className="page">
      <Link href="/creator">‹ Creator studio</Link>
      <h1 style={{ marginTop: 10 }}>Creator Pro</h1>
      {msg && <div className="card" role="status">{msg}</div>}

      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Your plan</h2><span className={`status${plan.pro ? " ok" : ""}`}>{plan.pro ? "Creator Pro" : "Free"}</span></div>
        <StorageMeter plan={plan} />
      </div>

      {!plan.pro && (
        <div className="card" style={{ background: "linear-gradient(135deg, rgba(209,6,127,.35), rgba(123,47,247,.35))" }}>
          <div style={{ fontSize: 36, fontWeight: 900 }}>{price}<span className="muted" style={{ fontWeight: 400 }}> a month</span></div>
          <p>✓ {plan.proMaxPosts === null ? "No limit on photos and videos" : `Up to ${plan.proMaxPosts} posts`}<br />✓ {fmtBytes(plan.proMaxBytes)} of storage, up from {fmtBytes(plan.maxBytes)}<br />{plan.proMaxLiveSeconds !== undefined && <>✓ {fmtHours(plan.proMaxLiveSeconds)} of saved lives, up from {fmtHours(plan.maxLiveSeconds!)}<br /></>}✓ Keep 80% of every sale, same as now</p>
          {(pay.card || pay.demo) && <button className="cta full" disabled={busy} onClick={() => send("POST", "ccbill")}>💳 Subscribe with card</button>}
          {pay.paypal && <button className={`cta full${pay.card ? " ghost" : ""}`} disabled={busy} onClick={() => send("POST", "paypal")}>Subscribe with PayPal</button>}
          {off && <p>Subscriptions open once payments are switched on.</p>}
          <p className="muted" style={{ marginBottom: 0 }}>{price} is charged today and then every month until you cancel. Cancel any time on this page and keep Pro until the month you paid for ends. If you stop, your posts are never deleted, but saved lives over the free limit are, oldest first.</p>
        </div>
      )}

      {plan.pro && plan.periodEnd && (
        <div className="card">
          {plan.status === "active" ? (
            <>
              <p style={{ marginTop: 0 }}>Renews {day(plan.periodEnd)}.</p>
              {!confirm ? <button className="cta ghost" onClick={() => setConfirm(true)}>Cancel subscription</button> : (
                <>
                  <p>You'll keep Pro until {day(plan.periodEnd)}. After that you can't add posts while you're over the free limits, but no posts are deleted. Saved lives over the free limit are deleted, oldest first.</p>
                  <div className="row"><button className="cta" onClick={() => setConfirm(false)}>Keep Pro</button>
                    <button className="cta ghost" disabled={busy} onClick={() => send("DELETE")}>{plan.provider === "ccbill" ? "Cancel at CCBill" : "Yes, cancel"}</button></div>
                </>
              )}
            </>
          ) : <p style={{ margin: 0 }}>Cancelled. You have Pro until {day(plan.periodEnd)}, and you won't be charged again.</p>}
        </div>
      )}
    </div>
  );
}
