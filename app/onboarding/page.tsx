"use client";
import Link from "next/link";
import { useState } from "react";
import { safeNext } from "@/lib/signin";
import { CONSENT_INTRO, CONSENT_KEYS, CONSENT_SECTIONS, CONSENT_TITLE, CONSENT_VERSION } from "@/lib/consent";

/**
 * One screen for both roles.
 * Buyer:  handle + DOB (18+).
 * Model:  + signed creator agreement (guidelines + pay, typed legal name), government ID check, payout setup.
 */
export default function Onboarding() {
  const [role, setRole] = useState<"buyer" | "model">("model");
  const [handle, setHandle] = useState("");
  const [dob, setDob] = useState("");
  const [bio, setBio] = useState("");
  const [c, setC] = useState<Record<string, boolean>>({});
  const [signatureName, setSignatureName] = useState("");
  const allTicked = CONSENT_KEYS.every((k) => c[k]);
  const signed = allTicked && signatureName.trim().includes(" ");
  const [msg, setMsg] = useState("");
  const [saved, setSaved] = useState(false);
  const toggle = (k: string) => setC({ ...c, [k]: !c[k] });
  const post = (url: string, body?: unknown) =>
    fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }).then((r) => r.json());

  const save = async () => {
    setMsg("");
    const j = await post("/api/onboarding", { role, handle, displayName: handle, birthdate: dob, bio, consent: c, signatureName, consentVersion: CONSENT_VERSION });
    if (j.error) return setMsg(j.error);
    // Came here from a Buy button: fans go straight back to finish buying.
    const next = safeNext(new URLSearchParams(location.search).get("next"));
    if (next && role === "buyer") { location.href = next; return; }
    setSaved(true); setMsg(j.demo ? "Saved (demo mode)." : "Saved.");
  };
  const verifyId = async () => {
    const j = await post("/api/onboarding", { role, handle, displayName: handle, birthdate: dob, bio, consent: c, signatureName, consentVersion: CONSENT_VERSION });
    if (j.error) return setMsg(`${j.error} (finish steps 1–2 first)`);
    location.href = "/verify";
  };
  const [payMethod, setPayMethod] = useState("paxum");
  const [payDest, setPayDest] = useState("");
  const payouts = async () => {
    const j = await post("/api/payout-details", { method: payMethod, destination: payDest });
    setMsg(j.error ?? (j.demo ? "Payout details saved (demo mode)." : "Payout details saved."));
  };

  return (
    <div className="page">
      <h1>Set up your account</h1>
      <div className="tabs" style={{ margin: "0 0 14px" }}>
        <button className={role === "buyer" ? "on" : ""} onClick={() => setRole("buyer")}>I'm a fan</button>
        <button className={role === "model" ? "on" : ""} onClick={() => setRole("model")}>I'm a model</button>
      </div>

      <div className="card">
        <h2>1. Profile</h2>
        <input placeholder="handle (letters, numbers, _)" value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} />
        <div style={{ height: 8 }} />
        <label className="muted">Date of birth (must be 18+)</label>
        <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
        {role === "model" && (<><div style={{ height: 8 }} /><input placeholder="Bio" value={bio} onChange={(e) => setBio(e.target.value)} /></>)}
      </div>

      {role === "model" && (
        <>
          <div className="card">
            <div className="row"><h2 style={{ margin: 0 }}>2. Creator agreement</h2><span className="status">{signed ? "Ready to sign ✓" : "Required"}</span></div>
            <p className="muted"><b>{CONSENT_TITLE}</b> · version {CONSENT_VERSION}</p>
            <p className="muted">{CONSENT_INTRO}</p>
            <p className="muted">Read first: <Link href="/legal/content-moderation" target="_blank">Community Guidelines</Link> · <Link href="/legal/creator-verification-and-consent" target="_blank">ID verification and consent</Link> · <Link href="/legal/anti-trafficking" target="_blank">Anti-trafficking</Link> · <Link href="/legal/refunds-and-chargebacks" target="_blank">Refunds and chargebacks</Link></p>
            {CONSENT_SECTIONS.map((sec) => (
              <div key={sec.title} style={{ marginTop: 10 }}>
                <h3 style={{ margin: "6px 0" }}>{sec.title}</h3>
                <p className="muted" style={{ margin: "0 0 4px" }}>{sec.intro}</p>
                {sec.items.map((i) => (
                  <label className="check" key={i.key}><input type="checkbox" checked={!!c[i.key]} onChange={() => toggle(i.key)} />{i.label}</label>
                ))}
              </div>
            ))}
            <label className="muted" htmlFor="sig">Signature: type your full legal name (must match your ID)</label>
            <input id="sig" placeholder="First and last name" value={signatureName} onChange={(e) => setSignatureName(e.target.value)} autoComplete="name" />
            <p className="muted" style={{ fontSize: 12 }}>By typing your name you sign this agreement electronically. Date: {new Date().toLocaleDateString()}</p>
          </div>
          <div className="card">
            <div className="row"><h2 style={{ margin: 0 }}>3. Verify your ID</h2><span className="status">Required to post</span></div>
            <p className="muted">Photo of your government ID + a selfie holding it. Reviewed by a real person, usually within 24 hours.</p>
            <button className="cta" onClick={verifyId}>🪪 Verify ID</button>
          </div>
          <div className="card">
            <div className="row"><h2 style={{ margin: 0 }}>4. Get paid</h2><span className="status">Required to sell</span></div>
            <p className="muted">You keep 80% of photo sales and gifts. Paid out weekly.</p>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="paxum">Paxum</option><option value="ach">US bank (ACH)</option>
              <option value="bank_wire">Bank wire</option><option value="crypto_usdc">USDC wallet</option>
            </select>
            <div style={{ height: 8 }} />
            <input placeholder="Account email, number, or wallet address" value={payDest} onChange={(e) => setPayDest(e.target.value)} />
            <button className="cta" onClick={payouts}>🏦 Save payout details</button>
          </div>
        </>
      )}

      <button className="cta full" onClick={save} disabled={role === "model" && !signed} style={role === "model" && !signed ? { opacity: 0.5 } : undefined}>
        {role === "model" ? "Sign agreement and save" : "Save"}
      </button>
      {msg && <p className="muted" style={{ textAlign: "center" }}>{msg}</p>}
      {saved && <p style={{ textAlign: "center" }}><Link href="/settings" className="cta ghost">Finish profile</Link> {role === "model" && <Link href="/live/go" className="cta">Go live</Link>}</p>}
    </div>
  );
}
