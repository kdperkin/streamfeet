"use client";
import { useState } from "react";

/** CEO dashboard sign-in: just the CEO username and password. */
export default function CeoLogin() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg("");
    const j = await fetch("/api/ceo/login", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }) }).then((r) => r.json()).catch(() => ({ error: "Couldn't reach the server" }));
    setBusy(false);
    if (j.error) return setMsg(j.error);
    const next = new URLSearchParams(location.search).get("next");
    location.href = next && next.startsWith("/ceo") ? next : "/ceo";
  };
  return (
    <div className="page">
      <h1>CEO dashboard</h1>
      <form className="card" onSubmit={submit}>
        <input placeholder="Username" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
        <div style={{ height: 8 }} />
        <input type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="cta full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        {msg && <p className="muted">{msg}</p>}
      </form>
    </div>
  );
}
