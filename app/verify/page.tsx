"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Slot = "front" | "back" | "selfie";
const SLOTS: { key: Slot; title: string; tip: string; capture: "environment" | "user"; required: boolean }[] = [
  { key: "front", title: "Front of your ID", tip: "Passport, driver's license or national ID. All four corners in frame, no glare.", capture: "environment", required: true },
  { key: "back", title: "Back of your ID", tip: "Skip this for a passport.", capture: "environment", required: false },
  { key: "selfie", title: "Selfie holding your ID", tip: "Hold the ID next to your face. Both must be clear and readable.", capture: "user", required: true },
];

/** Creator uploads ID + selfie. A real person reviews it in the review queue. */
export default function Verify() {
  const [files, setFiles] = useState<Partial<Record<Slot, File>>>({});
  const [status, setStatus] = useState<{ status: string; error?: string; reject_reason?: string } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/verify-id/manual").then((r) => r.json()).then(setStatus).catch(()=>setStatus({status:"error",error:"Status unavailable"})); }, []);

  const submit = async () => {
    if (!files.front || !files.selfie) return setMsg("Add the front of your ID and a selfie holding it.");
    setBusy(true); setMsg("");
    const fd = new FormData();
    (Object.keys(files) as Slot[]).forEach((k) => fd.set(k, files[k]!));
    const j = await fetch("/api/verify-id/manual", { method: "POST", body: fd }).then((r) => r.json()).catch(()=>({error:"Refresh to check submission status."})).finally(() => setBusy(false));
    if (j.error) return setMsg(j.error);
    setStatus({ status: "submitted" });
  };

  useEffect(() => {
    if (status?.status !== "submitted") return;
    const refresh = () => { if (!document.hidden) fetch("/api/verify-id/manual", {cache:"no-store"})
      .then(r=>r.ok?r.json():null).then(j=>{if(j && j.status!=="submitted") setStatus(j);}).catch(()=>{}); };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus",refresh);
    return ()=>{clearInterval(timer); window.removeEventListener("focus",refresh);};
  },[status?.status]);
  if (status?.error) return <main className="page">{status.error} <a href="/verify">Retry</a></main>;
  if (!status) return <div className="page"><p className="muted">Loading…</p></div>;
  if (status.status === "submitted" || status.status === "approved") {
    const done = status.status === "approved";
    return (
      <div className="page" style={{ display: "grid", placeItems: "center", textAlign: "center" }}>
        <div>
          <div style={{ fontSize: 56 }}>{done ? "✅" : "🕒"}</div>
          <h1>{done ? "You're verified" : "ID submitted"}</h1>
          <p className="muted">{done ? "You can sell photos and go live." : "A real person is checking it, usually within 24 hours. You'll see the result in Settings."}</p>
          <Link href="/settings" className="cta">Back to settings</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="page">
      <h1>Verify your ID</h1><p className="muted">Authorized reviewers, including your referring affiliate if assigned, may review your ID and selfie.</p>
      <p className="muted" style={{ marginTop: -6 }}>Required before you post or go live. Your ID photos are private: only our verification team sees them, and they're never shown on your profile.</p>
      {status.status === "rejected" && (
        <div className="card" style={{ borderColor: "var(--live)" }}><b>Last try wasn't approved</b><p className="muted" style={{ marginBottom: 0 }}>{status.reject_reason}</p></div>
      )}
      {SLOTS.map((s, i) => {
        const f = files[s.key];
        return (
          <label key={s.key} className="card idslot">
            <div className="idthumb" style={f ? { background: `center/cover url(${URL.createObjectURL(f)})` } : undefined}>{!f && (s.key === "selfie" ? "🤳" : "🪪")}</div>
            <div style={{ flex: 1 }}>
              <div className="row"><b>{i + 1}. {s.title}</b><span className={`status${f ? " ok" : ""}`}>{f ? "Added ✓" : s.required ? "Required" : "Optional"}</span></div>
              <p className="muted" style={{ margin: "4px 0 0" }}>{s.tip}</p>
              <span className="cta ghost" style={{ padding: "8px 14px" }}>{f ? "Retake" : "Take photo"}</span>
            </div>
            <input type="file" accept="image/*" capture={s.capture} hidden
              onChange={(e) => { const x = e.target.files?.[0]; if (x) setFiles((p) => ({ ...p, [s.key]: x })); }} />
          </label>
        );
      })}
      <button className="cta full" onClick={submit} disabled={busy}>{busy ? "Uploading…" : "Submit for review"}</button>
      {msg && <p className="muted" style={{ textAlign: "center" }}>{msg}</p>}
    </div>
  );
}
