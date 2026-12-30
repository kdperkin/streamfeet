"use client";
import { useState } from "react";

type Sub = { id: string; handle: string; created_at: string; front?: string; back?: string; selfie?: string };

/** One ID submission: compare the selfie to the ID, type in what the ID says, approve or reject. */
export default function IdReview({ sub, affiliate = false }: { sub: Sub; affiliate?: boolean }) {
  const [f, setF] = useState({ legalName: "", dob: "", idType: "drivers_license", last4: "", expiry: "", reason: "" });
  const [done, setDone] = useState("");
  const [err, setErr] = useState("");
  const send = async (approve: boolean) => {
    setErr("");
    const j = await fetch(affiliate ? "/api/affiliate/verify" : "/api/admin/verify", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: sub.id, approve, ...f }) }).then((r) => r.json());
    if (j.error) return setErr(j.error);
    setDone(approve ? "Approved ✓" : "Rejected");
  };
  if (done) return <div className="card"><div className="row"><b>@{sub.handle}</b><span className="status ok">{done}</span></div></div>;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="card">
      <div className="row"><b>@{sub.handle}</b><span className="muted">{new Date(sub.created_at).toLocaleString()}</span></div>
      <div className="idimgs">
        {(["front", "back", "selfie"] as const).map((k) => sub[k]
          ? <a key={k} href={sub[k]} target="_blank" rel="noreferrer" style={{ backgroundImage: `url(${sub[k]})` }}><span>{k}</span></a>
          : <div key={k} className="idthumb" style={{ width: "auto", height: "auto", aspectRatio: "3/4", fontSize: 12 }}>no {k}</div>)}
      </div>
      <p className="muted" style={{ marginTop: 0 }}>Check: same face in selfie and ID · ID looks real and unedited · not expired · 18+.</p>
      <input placeholder="Legal name on ID" value={f.legalName} onChange={set("legalName")} />
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <label style={{ flex: 1 }} className="muted">Date of birth<input type="date" value={f.dob} onChange={set("dob")} /></label>
        <label style={{ flex: 1 }} className="muted">Expires<input type="date" value={f.expiry} onChange={set("expiry")} /></label>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <select value={f.idType} onChange={set("idType")} style={{ flex: 1 }}>
          <option value="drivers_license">Driver's license</option><option value="passport">Passport</option>
          <option value="national_id">National ID</option><option value="other">Other</option>
        </select>
        <input style={{ flex: 1 }} placeholder="Last 4 of ID #" maxLength={4} value={f.last4} onChange={set("last4")} />
      </div>
      <button className="cta full" onClick={() => send(true)}>Approve</button>
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <select value={f.reason} onChange={set("reason")} style={{ flex: 1 }}>
          <option value="">Reject reason…</option>
          <option>Photo is blurry or cut off. Please retake with all corners visible.</option>
          <option>Selfie doesn't clearly show your face next to the ID.</option>
          <option>Face in selfie doesn't match the ID.</option>
          <option>ID is expired.</option>
          <option>ID shows you are under 18.</option>
          <option>ID looks edited or isn't a government ID.</option>
        </select>
        <button className="cta ghost" style={{ marginTop: 0 }} onClick={() => send(false)}>Reject</button>
      </div>
      {err && <p style={{ color: "var(--live)" }}>{err}</p>}
    </div>
  );
}
