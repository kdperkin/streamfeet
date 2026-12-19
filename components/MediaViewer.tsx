"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { money } from "@/lib/types";

type Item = { kind: "media" | "replay"; id: string; title: string; priceCents: number; isVideo: boolean; previewUrl?: string };

/** Opens a photo, video or saved live. Free or already unlocked: plays it. Locked: unlock with coins. */
export default function MediaViewer({ item, onClose, demo }: { item: Item; onClose: () => void; demo: boolean }) {
  const [state, setState] = useState<{ url?: string; locked?: boolean; login?: boolean; err?: string; loading: boolean }>({ loading: true });
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setState({ loading: true });
    if (item.kind === "replay") {
      const r = await fetch(`/api/replay/${item.id}?check=1`);
      if (r.ok) return setState({ loading: false, url: `/api/replay/${item.id}` });
      const j = await r.json().catch(() => ({}));
      return setState({ loading: false, locked: r.status === 402, err: r.status === 402 ? undefined : j.error });
    }
    const r = await fetch(`/api/media/${item.id}`);
    const j = await r.json().catch(() => ({}));
    if (j.url) return setState({ loading: false, url: j.url });
    setState({ loading: false, locked: !!j.locked, login: !!j.login, err: j.locked ? undefined : j.error });
  };
  useEffect(() => { load(); }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const unlock = async () => {
    setBusy(true);
    const r = item.kind === "replay"
      ? await fetch("/api/tickets", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ streamId: item.id, method: "wallet" }) })
      : await fetch(`/api/media/${item.id}`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (j.error) return setState((s) => ({ ...s, err: j.error }));
    if (j.demo) return setState({ loading: false, err: "Demo mode: unlocking is off." });
    load();
  };

  return (
    <>
      <div className="sheet-bg" onClick={onClose} />
      <div className="sheet">
        <h3>{item.title || (item.kind === "replay" ? "Saved live" : item.isVideo ? "Video" : "Photo")}</h3>
        {state.url ? (
          item.isVideo || item.kind === "replay"
            ? <video src={state.url} controls playsInline autoPlay style={{ width: "100%", maxHeight: "60dvh", borderRadius: 12, background: "#000" }} />
            : <img src={state.url} alt={item.title} style={{ width: "100%", maxHeight: "60dvh", objectFit: "contain", borderRadius: 12, background: "#000" }} />
        ) : (
          <div style={{ position: "relative", borderRadius: 12, overflow: "hidden", background: "#0e0e12", minHeight: 220, display: "grid", placeItems: "center" }}>
            {item.previewUrl && <img src={item.previewUrl} alt="" style={{ width: "100%", maxHeight: "50dvh", objectFit: "cover" }} />}
            <div style={{ position: "absolute", textAlign: "center" }}>
              {state.loading ? <span className="muted">Loading…</span> : state.locked ? <b style={{ fontSize: 22 }}>🔒 {money(item.priceCents)}</b> : null}
            </div>
          </div>
        )}
        {!state.loading && state.locked && !state.login && (
          <button className="cta full" disabled={busy || demo} onClick={unlock}>{busy ? "Unlocking…" : `Unlock for ${money(item.priceCents)} with coins`}</button>
        )}
        {state.login && <Link href="/login" className="cta full">Log in to unlock</Link>}
        {state.err && <p className="muted" style={{ textAlign: "center" }}>{state.err}{/coins/i.test(state.err) && <> <Link href="/dashboard" style={{ textDecoration: "underline" }}>Load coins</Link></>}</p>}
      </div>
    </>
  );
}
