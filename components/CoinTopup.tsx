"use client";
import { useState } from "react";
import { money } from "@/lib/types";
import PayPicker, { topupProviders, type Provider } from "@/components/PayPicker";
import { usePayMethods } from "@/lib/usePayMethods";

const AMOUNTS = [1000, 2500, 5000, 10000]; // $10 minimum per load

/** Load coins straight from the fan dashboard. Same checkout as the Wallet page. */
export default function CoinTopup() {
  const pay = usePayMethods();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(0);
  const [picked, setPicked] = useState<Provider | null>(null);
  const options = topupProviders(pay);
  const via = picked ?? options[0] ?? "ccbill";
  const load = async (cents: number) => {
    setMsg(""); setBusy(cents);
    const r = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topupCents: cents, provider: via }) });
    const j = await r.json().catch(() => ({}));
    setBusy(0);
    if (j.url) location.href = j.url;
    else if (j.demo) setMsg(`Demo mode: ${money(cents)} added.`);
    else setMsg(j.error ?? "Couldn't start checkout");
  };
  const off = !pay.demo && !options.length;
  return (
    <>
      <PayPicker options={options} value={via} onPick={setPicked} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginTop: 10 }}>
        {AMOUNTS.map((c) => (
          <button key={c} className="cta" style={{ marginTop: 0, justifyContent: "center", padding: "10px 0" }} disabled={off || !!busy} onClick={() => load(c)}>
            {busy === c ? "…" : `+${money(c)}`}
          </button>
        ))}
      </div>
      {off && <p className="muted" style={{ marginBottom: 0 }}>Loading coins opens once payments are switched on.</p>}
      {msg && <p className="muted" style={{ marginBottom: 0 }}>{msg}</p>}
    </>
  );
}
