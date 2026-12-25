"use client";
import { useEffect, useState } from "react";
import { PAYOUT_METHODS } from "@/lib/payout-methods";
import { usePayMethods } from "@/lib/usePayMethods";

const RETURNED: Record<string, string> = {
  connected: "PayPal connected ✓ Your withdrawals go there now.", cancelled: "PayPal wasn't connected.",
  failed: "PayPal couldn't connect. Try again, or enter your PayPal email instead.", off: "Connect PayPal isn't open yet. Enter your PayPal email instead.",
};

/** Where a creator gets paid. Used in Settings and in account setup. */
export default function PayoutAccount({ method, destination, connected, onSaved }: {
  method?: string | null; destination?: string | null; connected?: boolean; onSaved?: (method: string, destination: string) => void;
}) {
  const pay = usePayMethods();
  const [m, setM] = useState(method ?? "paypal");
  const [dest, setDest] = useState(connected ? "" : destination ?? "");
  const [linked, setLinked] = useState(!!connected);
  const [msg, setMsg] = useState("");
  useEffect(() => { setMsg(RETURNED[new URLSearchParams(location.search).get("payout") ?? ""] ?? ""); }, []);

  const save = async () => {
    const j = await fetch("/api/payout-details", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ method: m, destination: dest }) })
      .then((r) => r.json()).catch(() => ({ error: "Couldn't save. Try again." }));
    setMsg(j.error ?? "Payout account saved ✓");
    if (!j.error) { setLinked(false); onSaved?.(m, dest); }
  };
  return (
    <>
      <select aria-label="Payout method" value={m} onChange={(e) => { setM(e.target.value); setDest(e.target.value === method && !connected ? destination ?? "" : ""); setMsg(""); }}>
        {Object.entries(PAYOUT_METHODS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
      <div style={{ height: 8 }} />
      {m === "paypal" && linked && <p className="status ok" style={{ display: "inline-block" }}>Your PayPal account is connected ✓</p>}
      {m === "paypal" && pay.paypalConnect && (
        <>
          <a href="/api/paypal/connect" className="cta full">{linked ? "Connect a different PayPal" : "Connect PayPal"}</a>
          <p className="muted">You sign in on PayPal. We never see your password. Or type your PayPal email:</p>
        </>
      )}
      <input aria-label="Payout account" value={dest} onChange={(e) => setDest(e.target.value)} placeholder={PAYOUT_METHODS[m].placeholder} type={m === "paypal" || m === "paxum" ? "email" : "text"} />
      {m === "paypal" && <p className="muted">Check the spelling. Money sent to the wrong email can be claimed by its owner.</p>}
      {m === "paxum" && <p className="muted">No Paxum yet? Sign up free at <a href="https://www.paxum.com" target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>paxum.com</a>, then enter the email you used.</p>}
      <button className="cta full" onClick={save} disabled={!dest.trim()}>Save payout account</button>
      {msg && <p className="muted" role="status">{msg}</p>}
    </>
  );
}
