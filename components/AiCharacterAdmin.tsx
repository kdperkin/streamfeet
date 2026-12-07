"use client";
import { useState } from "react";

type Opt = { id: string; name: string };
const post = async (url: string, body: FormData | object) => {
  const init: RequestInit = body instanceof FormData ? { method: "POST", body }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  return fetch(url, init).then((r) => r.json()).catch(() => ({ error: "Request failed" }));
};
const done = (j: any, set: (s: string) => void, ok: string) => set(j.error ?? (j.demo ? `${ok} (demo mode: nothing is stored)` : `${ok} ✓ Refresh to see it.`));

/** Add a character. It always starts on hold. */
export function AddCharacterForm() {
  const [msg, setMsg] = useState("");
  return (
    <form className="card" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; const j = await post("/api/admin/ai-characters", new FormData(f)); done(j, setMsg, "Added on hold"); if (!j.error) f.reset(); }}>
      <h2 style={{ marginTop: 0 }}>Add an AI character</h2>
      <p className="muted">New characters start <b>on hold</b> and are hidden until you release them.</p>
      <input name="name" placeholder="Fictional name" required />
      <div style={{ height: 8 }} />
      <input name="description" placeholder="Short description (optional)" />
      <div style={{ height: 8 }} />
      <input name="image" type="file" accept="image/*" required />
      <p className="muted" style={{ marginBottom: 0 }}>Cleared for:</p>
      {[["gallery", "AI Character Gallery"], ["banner", "Promo banners"], ["landing", "Landing pages"], ["demo", "App demos"]].map(([v, l]) => (
        <label className="check" key={v}><input type="checkbox" name="uses" value={v} defaultChecked={v === "gallery"} />{l}</label>
      ))}
      <button className="cta">Add character</button>
      {msg && <p className="muted">{msg}</p>}
    </form>
  );
}

/** Upload an AI Character IP and Commercial Use Authorization Agreement. */
export function AgreementForm({ chars }: { chars: Opt[] }) {
  const [msg, setMsg] = useState("");
  const [exec, setExec] = useState(false);
  return (
    <form className="card" onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; const j = await post("/api/admin/ai-characters/agreements", new FormData(f)); done(j, setMsg, "Agreement filed"); if (!j.error) { f.reset(); setExec(false); } }}>
      <h2 style={{ marginTop: 0 }}>File an IP / commercial-use agreement</h2>
      <p className="muted">Stored separately from creator consent forms. Admins only.</p>
      <select name="characterId" defaultValue=""><option value="">Covers all Manitech characters</option>{chars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <div style={{ height: 8 }} />
      <input name="title" placeholder="AI Character IP and Commercial Use Authorization Agreement" />
      <div style={{ height: 8 }} />
      <input name="file" type="file" accept="application/pdf" required />
      <label className="muted">Effective date<input name="effectiveDate" type="date" /></label>
      <label className="check"><input type="checkbox" name="executed" checked={exec} onChange={() => setExec(!exec)} />This copy is signed by an authorized Manitech representative</label>
      {exec && <input name="signedBy" placeholder="Signer's name and title" required />}
      <p className="muted" style={{ fontSize: 12 }}>Unsigned drafts can be filed for reference, but only a signed agreement lets you release a character.</p>
      <button className="cta">⬆ Upload agreement</button>
      {msg && <p className="muted">{msg}</p>}
    </form>
  );
}

/** Release (with provenance), put back on hold, or retire one character. */
export function StatusControls({ id, status }: { id: string; status: string }) {
  const [msg, setMsg] = useState("");
  const [type, setType] = useState("generator_output");
  const [ref, setRef] = useState("");
  const [notes, setNotes] = useState("");
  const send = async (s: string) => done(await post("/api/admin/ai-characters/status", { id, status: s, provenanceType: type, provenanceRef: ref, notes }), setMsg, s === "released" ? "Released" : s === "held" ? "Put on hold" : "Retired");
  return (
    <div>
      {status !== "released" && (<>
        <p className="muted" style={{ marginBottom: 4 }}>To release, record where the image came from:</p>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="generator_output">Generator output record (tool, account, job or prompt id, date)</option>
          <option value="license_record">License record (licensor, license number)</option>
        </select>
        <div style={{ height: 6 }} />
        <input placeholder="Reference, e.g. job id or license number" value={ref} onChange={(e) => setRef(e.target.value)} />
        <div style={{ height: 6 }} />
        <input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </>)}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {status !== "released" && <button className="cta" onClick={() => send("released")}>Release</button>}
        {status === "released" && <button className="cta ghost" onClick={() => send("held")}>Put on hold</button>}
        {status !== "retired" && <button className="cta ghost" onClick={() => send("retired")}>Retire</button>}
      </div>
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}
