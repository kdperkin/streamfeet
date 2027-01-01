"use client";
import { useState } from "react";

/** Shows a sign-up link with Copy and, on phones, Share. */
export default function LinkShare({ url, off }: { url: string; off?: boolean }) {
  const [msg, setMsg] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMsg("Copied"); }
    catch { setMsg("Press and hold the link to copy it."); }
  };
  const share = async () => {
    if (!navigator.share) return copy();
    await navigator.share({ title: "Join me on Streamfeet", url }).catch(() => {});
  };
  return (
    <>
      <p className="muted" style={{ userSelect: "all", overflowWrap: "anywhere", margin: "6px 0" }}>{url}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="cta" disabled={off} onClick={copy}>Copy link</button>
        <button type="button" className="cta ghost" disabled={off} onClick={share}>Share</button>
      </div>
      {msg && <p className="muted" role="status" style={{ margin: "8px 0 0" }}>{msg}</p>}
    </>
  );
}
