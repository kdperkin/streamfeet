"use client";
import { useState } from "react";
import type { CeoView } from "@/lib/ceo-views";

/** One tap from the CEO login to the owner's own fan or creator account. */
export default function CeoViewButton({ view, label, className }: { view: CeoView; label: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const open = async () => {
    setBusy(true); setErr("");
    const r = await fetch("/api/ceo/switch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ view }) }).catch(() => null);
    if (r?.status === 401) { location.href = "/ceo/login"; return; }
    const j = await r?.json().catch(() => null);
    if (!j?.ok) { setBusy(false); setErr(j?.error ?? "Couldn't reach the server"); return; }
    location.href = view === "creator" ? "/creator" : "/dashboard";
  };
  return (
    <>
      <button className={className} disabled={busy} onClick={open}>{busy ? "Opening…" : label}</button>
      {err && <span className="muted" role="alert">{err}</span>}
    </>
  );
}
