"use client";
import { useState } from "react";

/** Admin: attach a creator's own signed consent PDF. Stored for records only; it does not tick any boxes. */
export default function ConsentDocUpload() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true); setMsg("");
    const form = e.currentTarget;
    const j = await fetch("/api/admin/consent-docs", { method: "POST", body: new FormData(form) }).then((r) => r.json()).catch(() => ({ error: "Upload failed" }));
    setBusy(false);
    if (j.error) return setMsg(j.error);
    form.reset();
    setMsg(j.demo ? "Uploaded (demo mode: nothing is stored)." : "Uploaded ✓ Refresh to see it in the list.");
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ marginTop: 0 }}>Upload a signed consent PDF</h2>
      <p className="muted">For forms a creator signed outside the app. Kept private, admins only. This does not tick any boxes: the creator still signs the in-app agreement themselves before they can post.</p>
      <input name="handle" placeholder="Creator handle, e.g. kaylapedi" required />
      <div style={{ height: 8 }} />
      <input name="file" type="file" accept="application/pdf" required />
      <div style={{ height: 8 }} />
      <input name="note" placeholder="Note (optional), e.g. signed 12/01 at studio" />
      <button className="cta" disabled={busy}>{busy ? "Uploading…" : "⬆ Upload PDF"}</button>
      {msg && <p className="muted">{msg}</p>}
    </form>
  );
}
