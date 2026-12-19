"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/types";
import { usePayMethods } from "@/lib/usePayMethods";
import { signInToBuy } from "@/lib/signin";

type Txn = { kind: string; amount_cents: number; note: string; created_at: string };
type Payout = { amount_cents: number; method: string; status: string; created_at: string; paid_at?: string };
type W = {
  role: string; balanceCents: number; txns: Txn[]; error?: string;
  earnings?: { pending_cents: number; available_cents: number; in_payout_cents: number; paid_cents: number };
  payouts?: Payout[]; payoutMethod?: string | null;
};
const TOPUPS = [1000, 2500, 5000, 10000, 25000];
const METHOD: Record<string, string> = { paxum: "Paxum", ach: "US bank (ACH)", bank_wire: "Bank wire", crypto_usdc: "USDC wallet" };
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export default function Wallet() {
  const [w, setW] = useState<W | null>(null);
  const [msg, setMsg] = useState("");
  const [via, setVia] = useState<"ccbill" | "paypal">("ccbill");
  const pay = usePayMethods();
  useEffect(() => { if (pay.paypal && !pay.card) setVia("paypal"); }, [pay.paypal, pay.card]);
  const load = () => fetch("/api/wallet").then((r) => { if (r.status === 401) { signInToBuy(); return null; } return r.json(); }).then((j) => j && setW(j));
  useEffect(() => {
    load();
    const p = new URLSearchParams(location.search).get("paypal");
    if (p) setMsg({ success: "PayPal payment received. Your balance is updated.", pending: "PayPal is still processing your payment. Your balance updates when it clears.",
      cancelled: "PayPal checkout cancelled.", failed: "PayPal payment didn't go through. You weren't charged." }[p] ?? "");
  }, []);

  const topup = async (cents: number) => {
    const r = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ topupCents: cents, provider: via }) });
    if (r.status === 401) return signInToBuy();
    const j = await r.json();
    if (j.url) location.href = j.url;
    else if (j.demo && w) { setW({ ...w, balanceCents: w.balanceCents + cents,
      txns: [{ kind: "topup", amount_cents: cents, note: "Wallet top-up (demo)", created_at: new Date().toISOString() }, ...w.txns] }); }
    else setMsg(j.error ?? "Couldn't start checkout");
  };
  const withdraw = async () => {
    const j = await fetch("/api/wallet/withdraw", { method: "POST" }).then((r) => r.json());
    if (j.error) return setMsg(j.error);
    if (j.demo && w?.earnings) {
      const amt = w.earnings.available_cents;
      setW({ ...w, earnings: { ...w.earnings, available_cents: 0, in_payout_cents: amt },
        payouts: [{ amount_cents: amt, method: w.payoutMethod ?? "paxum", status: "requested", created_at: new Date().toISOString() }, ...(w.payouts ?? [])] });
    } else load();
    setMsg("Withdrawal requested. You'll be paid within 3 business days.");
  };

  if (!w) return <div className="page"><p className="muted">Loading…</p></div>;
  if (w.error) return <div className="page"><h1>Wallet</h1><p>{w.error}</p><Link href="/login" className="cta">Sign in</Link></div>;
  const e = w.earnings;

  return (
    <div className="page">
      <h1>Wallet</h1>

      {e && (
        <div className="card">
          <div className="row"><h2 style={{ margin: 0 }}>My earnings</h2><span className="status ok">You keep 80%</span></div>
          <div style={{ fontSize: 36, fontWeight: 900, margin: "10px 0 2px" }}>{money(e.available_cents)}</div>
          <div className="muted">Ready to withdraw</div>
          <div className="row" style={{ margin: "12px 0", gap: 8 }}>
            <div className="mini"><b>{money(e.pending_cents)}</b><span className="muted">On hold (7 days)</span></div>
            <div className="mini"><b>{money(e.in_payout_cents)}</b><span className="muted">Being sent</span></div>
            <div className="mini"><b>{money(e.paid_cents)}</b><span className="muted">Paid out</span></div>
          </div>
          {w.payoutMethod ? (
            <>
              <button className="cta full" onClick={withdraw} disabled={e.available_cents < 2000 || e.in_payout_cents > 0}>
                Withdraw {money(e.available_cents)} to {METHOD[w.payoutMethod] ?? w.payoutMethod}
              </button>
              <p className="muted">Minimum $20. New earnings unlock after 7 days to cover chargebacks. <Link href="/onboarding" style={{ textDecoration: "underline" }}>Change payout method</Link></p>
            </>
          ) : <Link href="/onboarding" className="cta full">Add payout details to withdraw</Link>}
          {(w.payouts ?? []).length > 0 && <h2 style={{ marginTop: 16 }}>Withdrawals</h2>}
          {(w.payouts ?? []).map((p, i) => (
            <div key={i} className="txn"><span>{METHOD[p.method] ?? p.method}<br /><span className="muted">{day(p.created_at)}</span></span>
              <span style={{ textAlign: "right" }}>{money(p.amount_cents)}<br />
                <span className={`status${p.status === "paid" ? " ok" : ""}`}>{p.status === "requested" ? "Processing" : p.status === "paid" ? "Paid" : "Returned"}</span></span></div>
          ))}
        </div>
      )}

      <div className="card">
        <h2>{e ? "Spending balance" : "My balance"}</h2>
        <div style={{ fontSize: 36, fontWeight: 900, margin: "4px 0" }}>{money(w.balanceCents)}</div>
        <p className="muted" style={{ marginTop: 0 }}>Use it to send gifts during lives. Paid securely through {via === "paypal" ? "PayPal" : "CCBill"}.</p>
        {pay.paypal && (
          <div className="row" style={{ gap: 8, marginBottom: 10 }}>
            <button className={`cta${via === "ccbill" ? "" : " ghost"}`} onClick={() => setVia("ccbill")}>💳 Card</button>
            <button className={`cta${via === "paypal" ? "" : " ghost"}`} onClick={() => setVia("paypal")}>PayPal</button>
          </div>
        )}
        <div className="topups">
          {TOPUPS.map((c) => <button key={c} className="cta ghost" onClick={() => topup(c)}>+{money(c)}</button>)}
        </div>
        {w.txns.length > 0 && <h2 style={{ marginTop: 16 }}>History</h2>}
        {w.txns.map((t, i) => (
          <div key={i} className="txn"><span>{t.note}<br /><span className="muted">{day(t.created_at)}</span></span>
            <b style={{ color: t.amount_cents > 0 ? "var(--ok)" : undefined }}>{t.amount_cents > 0 ? "+" : "−"}{money(Math.abs(t.amount_cents))}</b></div>
        ))}
      </div>
      {msg && <p className="muted" style={{ textAlign: "center" }}>{msg}</p>}
    </div>
  );
}
