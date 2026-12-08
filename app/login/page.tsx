"use client";
import Logo from "@/components/Logo";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Sign up (fan or model) or log in. Sign-up is one step: the server creates the account, profile and
 * wallet with no verification email, then we sign in here. Models go on to /onboarding to sign the
 * creator agreement and verify their ID; fans go straight to the feed.
 */
export default function Login() {
  const [mode, setMode] = useState<"signup" | "login" | "reset">("signup");
  const [role, setRole] = useState<"buyer" | "model">("buyer");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [handle, setHandle] = useState("");
  const [dob, setDob] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const demo = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setMsg("");
    if (demo) return setMsg("Sign-ups are off: this site isn't connected to the database yet.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setMsg("Enter a valid email");
    const sb = supabaseBrowser();
    setBusy(true);
    try {
      if (mode === "reset") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/settings` });
        return setMsg(error ? error.message : "Check your email for a reset link.");
      }
      if (pw.length < 8) return setMsg("Password must be at least 8 characters");
      if (mode === "signup") {
        const r = await fetch("/api/auth/signup", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password: pw, handle, birthdate: dob, role }),
        });
        const j = await r.json().catch(() => ({ error: "Something went wrong. Try again." }));
        if (j.error) return setMsg(j.error);
      }
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error || !data.user) return setMsg(mode === "signup" ? `Account created, but sign-in failed: ${error?.message}` : "Wrong email or password");
      const { data: p } = await sb.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
      location.href = !p ? "/onboarding" : p.role === "model" && mode === "signup" ? "/onboarding" : "/";
    } finally { setBusy(false); }
  };

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "center" }}><Logo /></div>
      {demo && <p className="muted" style={{ textAlign: "center", margin: 0 }}>Sign-ups are off: this site isn't connected to the database yet.</p>}
      {mode !== "reset" && (
        <div className="tabs" style={{ margin: 0 }}>
          <button type="button" className={mode === "signup" ? "on" : ""} onClick={() => { setMode("signup"); setMsg(""); }}>Create account</button>
          <button type="button" className={mode === "login" ? "on" : ""} onClick={() => { setMode("login"); setMsg(""); }}>Log in</button>
        </div>
      )}
      {mode === "reset" && <h1>Reset password</h1>}
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {mode === "signup" && (
          <div className="tabs" style={{ margin: 0 }}>
            <button type="button" className={role === "buyer" ? "on" : ""} onClick={() => setRole("buyer")}>I'm a fan</button>
            <button type="button" className={role === "model" ? "on" : ""} onClick={() => setRole("model")}>I'm a model</button>
          </div>
        )}
        <input type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== "reset" && (
          <input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"}
            placeholder={mode === "signup" ? "Password (8+ characters)" : "Password"} value={pw} onChange={(e) => setPw(e.target.value)} />
        )}
        {mode === "signup" && (
          <>
            <input placeholder="Username (letters, numbers, _)" autoCapitalize="none" autoCorrect="off" value={handle}
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} maxLength={24} />
            <label className="muted" style={{ margin: 0 }}>Date of birth (18+)
              <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} style={{ width: "100%" }} />
            </label>
          </>
        )}
        <button type="submit" className="cta full" disabled={busy}>
          {busy ? "One moment…" : mode === "signup" ? "Create account" : mode === "login" ? "Log in" : "Send reset link"}
        </button>
      </form>
      {mode === "signup" && <p className="muted" style={{ margin: 0 }}>
        {role === "model" ? "Next you'll sign the creator agreement and verify your ID before posting." : "No email confirmation needed. You're in right away."}</p>}
      {mode === "login" && <button type="button" className="muted" onClick={() => setMode("reset")}>Forgot password?</button>}
      {mode === "reset" && <button type="button" className="muted" onClick={() => setMode("login")}>Back to log in</button>}
      {msg && <p style={{ textAlign: "center" }}>{msg}</p>}
    </div>
  );
}
