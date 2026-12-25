"use client";
import { useState } from "react";
import AdminActions from "@/components/AdminActions";

/** CEO buttons for one withdrawal. PayPal ones can be sent from here; the rest are paid by hand. */
export default function PayoutActions({ id, method, status, canSend }: { id: string; method: string; status: string; canSend: boolean }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(status === "sending");
  const send = async () => {
    setBusy(true);
    const j = await fetch("/api/admin/payout-send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) })
      .then((r) => r.json()).catch(() => ({ ok: false, message: "No answer. Refresh the page to see where this payout stands." }));
    setBusy(false); setMsg(j.message); if (j.ok) setSent(true);
  };
  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {method === "paypal" && canSend && <button className="cta" style={{ marginTop: 0 }} disabled={busy} onClick={send}>{busy ? "…" : sent ? "Check status" : "Send with PayPal"}</button>}
        {!sent && !busy && <AdminActions kind="payout" id={id} actions={[["paid", "Mark paid"], ["reject", "Return to balance"]]} />}
      </div>
      {msg && <p className="muted" role="status" style={{ marginBottom: 0 }}>{msg}</p>}
    </>
  );
}
