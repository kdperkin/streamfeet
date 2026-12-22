"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/types";
import { supabaseBrowser } from "@/lib/supabase/client";

type Photo = { id: string; caption: string; price_cents: number; status: string; likes_count: number };
type Me = {
  error?: string; needsOnboarding?: boolean; demo?: boolean; email: string; handle: string; displayName: string; bio: string;
  avatarUrl: string | null; role: string; idStatus: string; consented: boolean; consentCurrent?: boolean;
  payoutMethod: string | null; payoutDestination: string | null; photos: Photo[];
};
const ID_LABEL: Record<string, [string, boolean]> = {
  verified: ["Verified ✓", true], pending: ["In review", false], rejected: ["Not approved", false], none: ["Not started", false],
};
const PHOTO_LABEL: Record<string, string> = { approved: "Live", pending_review: "In review", rejected: "Rejected" };
const post = (url: string, body: unknown, method = "POST") =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

/** Creator (and fan) settings: profile, picture, payouts, verification, content, account. */
export default function Settings() {
  const [me, setMe] = useState<Me | null>(null);
  const [form, setForm] = useState({ handle: "", displayName: "", bio: "" });
  const [pay, setPay] = useState({ method: "paxum", destination: "" });
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [avatar, setAvatar] = useState<string | null>(null);
  const [newPw, setNewPw] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const note = (k: string, v: string) => setMsg((m) => ({ ...m, [k]: v }));

  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((m: Me) => {
      if (m.needsOnboarding) { location.href = "/onboarding"; return; }
      setMe(m);
      if (!m.error) {
        setForm({ handle: m.handle, displayName: m.displayName, bio: m.bio });
        setPay({ method: m.payoutMethod ?? "paxum", destination: m.payoutDestination ?? "" });
        setAvatar(m.avatarUrl);
      }
    });
  }, []);

  if (!me) return <div className="page"><p className="muted">Loading…</p></div>;
  if (me.error) return <div className="page"><h1>Settings</h1><p>{me.error}</p><Link href="/login" className="cta">Log in</Link></div>;
  const isModel = me.role === "model";

  const saveProfile = async () => {
    const j = await post("/api/profile", form, "PATCH");
    note("profile", j.error ?? "Saved ✓");
  };
  const uploadAvatar = async (f?: File) => {
    if (!f) return;
    setAvatar(URL.createObjectURL(f));
    const fd = new FormData(); fd.set("file", f);
    const j = await fetch("/api/profile/avatar", { method: "POST", body: fd }).then((r) => r.json());
    note("profile", j.error ?? "Photo updated ✓");
  };
  const savePayout = async () => {
    const j = await post("/api/payout-details", pay);
    note("pay", j.error ?? "Payout account saved ✓");
    if (!j.error) setMe({ ...me, payoutMethod: pay.method, payoutDestination: pay.destination });
  };
  const verifyId = () => { location.href = "/verify"; };
  const removePhoto = async (id: string) => {
    const j = await fetch(`/api/photos/${id}`, { method: "DELETE" }).then((r) => r.json());
    if (j.error) return note("photos", j.error);
    setMe({ ...me, photos: me.photos.filter((p) => p.id !== id) });
  };
  const changePw = async () => {
    if (me.demo) return note("acct", "Demo mode: accounts are off.");
    if (newPw.length < 8) return note("acct", "Password must be at least 8 characters");
    const { error } = await supabaseBrowser().auth.updateUser({ password: newPw });
    note("acct", error ? error.message : "Password changed ✓"); setNewPw("");
  };
  const signOut = async () => { await post("/api/auth/signout", {}); location.href = "/login"; };
  const [idText, idOk] = ID_LABEL[me.idStatus] ?? ID_LABEL.none;

  return (
    <div className="page">
      <div className="row"><Link href={`/u/${me.handle}`}>‹ My profile</Link><span className="muted">{me.email}</span></div>
      <h1 style={{ marginTop: 10 }}>Settings</h1>

      <div className="card">
        <h2>Profile</h2>
        <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 12 }}>
          <button onClick={() => fileRef.current?.click()} aria-label="Change profile photo"
            className="avatar" style={{ width: 72, height: 72, background: avatar ? `center/cover url(${avatar})` : "var(--pink)", fontSize: 28 }}>
            {!avatar && (form.displayName || me.handle).slice(0, 1).toUpperCase()}
          </button>
          <div><button className="cta ghost" style={{ marginTop: 0 }} onClick={() => fileRef.current?.click()}>Change photo</button>
            <p className="muted" style={{ margin: "4px 0 0" }}>Square image, up to 5MB</p></div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => uploadAvatar(e.target.files?.[0])} />
        </div>
        <label className="muted">Display name</label>
        <input value={form.displayName} maxLength={40} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
        <div style={{ height: 8 }} />
        <label className="muted">Handle</label>
        <input value={form.handle} maxLength={24} onChange={(e) => setForm({ ...form, handle: e.target.value.toLowerCase() })} />
        <div style={{ height: 8 }} />
        <label className="muted">Bio</label>
        <textarea rows={3} maxLength={300} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        <button className="cta full" onClick={saveProfile}>Save profile</button>
        {msg.profile && <p className="muted">{msg.profile}</p>}
      </div>

      {isModel && (
        <>
          <div className="card">
            <div className="row"><h2 style={{ margin: 0 }}>Payout account</h2>
              <span className={`status${me.payoutMethod ? " ok" : ""}`}>{me.payoutMethod ? "Connected ✓" : "Not set"}</span></div>
            <p className="muted">Where your withdrawals are sent. Paxum is the most common for creators.</p>
            <select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
              <option value="paxum">Paxum</option><option value="ach">US bank (ACH)</option>
              <option value="bank_wire">Bank wire</option><option value="crypto_usdc">USDC wallet</option>
            </select>
            <div style={{ height: 8 }} />
            <input value={pay.destination} onChange={(e) => setPay({ ...pay, destination: e.target.value })}
              placeholder={pay.method === "paxum" ? "Your Paxum account email" : pay.method === "crypto_usdc" ? "USDC wallet address" : "Routing + account number"} />
            {pay.method === "paxum" && <p className="muted">No Paxum yet? Sign up free at <a href="https://www.paxum.com" target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>paxum.com</a>, then enter the email you used.</p>}
            <button className="cta full" onClick={savePayout}>Save payout account</button>
            {msg.pay && <p className="muted">{msg.pay}</p>}
            <Link href="/wallet" className="cta ghost full">Go to my earnings</Link>
          </div>

          <div className="card">
            <h2>Verification</h2>
            <div className="row txn"><span>18+ ID check</span><span className={`status${idOk ? " ok" : ""}`}>{idText}</span></div>
            <div className="row txn"><span>Content &amp; consent agreement</span>
              <span className={`status${me.consented ? " ok" : ""}`}>{me.consented ? "Signed ✓" : "Not signed"}</span></div>
            {!idOk && me.idStatus !== "pending" && <button className="cta" onClick={verifyId}>{me.idStatus === "rejected" ? "See why and retry" : "Verify my ID"}</button>}
            {!me.consented && <Link href="/onboarding" className="cta ghost">Sign agreement</Link>}
            {me.consented && me.consentCurrent === false && (
              <p className="muted">The creator agreement was updated. <Link href="/onboarding">Review and sign the new version</Link>.</p>
            )}
            {msg.id && <p className="muted">{msg.id}</p>}
          </div>

          <div className="card">
            <div className="row"><h2 style={{ margin: 0 }}>My photos</h2><Link href="/upload" className="cta" style={{ marginTop: 0 }}>+ Upload</Link></div>
            {me.photos.length === 0 && <p className="muted">No photos yet.</p>}
            {me.photos.map((p) => (
              <div key={p.id} className="txn">
                <span>{p.caption || "Untitled"}<br /><span className="muted">{money(p.price_cents)} · ♥ {p.likes_count}</span></span>
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className={`status${p.status === "approved" ? " ok" : ""}`}>{PHOTO_LABEL[p.status] ?? p.status}</span>
                  <button className="muted" onClick={() => removePhoto(p.id)} aria-label="Delete photo">Delete</button>
                </span>
              </div>
            ))}
            {msg.photos && <p className="muted">{msg.photos}</p>}
          </div>
        </>
      )}

      {!isModel && (
        <div className="card"><h2>Become a creator</h2><p className="muted">Sell photos and go live. Takes about 5 minutes.</p>
          <Link href="/onboarding" className="cta">Start</Link></div>
      )}

      <div className="card">
        <h2>Account</h2>
        <Link href="/dashboard" className="list-btn">My dashboard</Link>
        <Link href="/wallet" className="list-btn">Wallet</Link>
        <div style={{ display: "flex", gap: 8, padding: "10px 0" }}>
          <input type="password" autoComplete="new-password" placeholder="New password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          <button className="cta ghost" style={{ marginTop: 0, whiteSpace: "nowrap" }} onClick={changePw}>Change</button>
        </div>
        {msg.acct && <p className="muted">{msg.acct}</p>}
        <Link href="/legal" className="list-btn">Policies and guidelines</Link>
        <button className="list-btn" style={{ color: "var(--live)" }} onClick={signOut}>Log out</button>
      </div>
    </div>
  );
}
