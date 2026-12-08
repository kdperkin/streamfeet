"use client";
import Logo from "@/components/Logo";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Sign up / log in with email + password (or a one-time email link). New accounts go to /onboarding. */
export default function Login() {
  const [mode, setMode] = useState<"signup" | "login" | "reset">("signup");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const demo = !process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cb = () => `${location.origin}/auth/callback`;

  const submit = async () => {
    setMsg("");
    if (demo) return setMsg("Demo mode: accounts are off. You're browsing as a sample model.");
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
        const { data, error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: cb() } });
        if (error) return setMsg(error.message);
        if (!data.session) return setMsg("Check your email to confirm your account, then come back and log in.");
        location.href = "/onboarding";
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) return setMsg("Wrong email or password");
        location.href = "/";
      }
    } finally { setBusy(false); }
  };
  const magic = async () => {
    if (demo) return setMsg("Demo mode: accounts are off.");
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { emailRedirectTo: cb() } });
    setMsg(error ? error.message : "Check your email for a sign-in link.");
  };

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "center" }}><Logo /></div>
      {mode !== "reset" && (
        <div className="tabs" style={{ margin: 0 }}>
          <button className={mode === "signup" ? "on" : ""} onClick={() => setMode("signup")}>Create account</button>
          <button className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>Log in</button>
        </div>
      )}
      {mode === "reset" && <h1>Reset password</h1>}
      <input type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {mode !== "reset" && (
        <input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"}
          placeholder={mode === "signup" ? "Password (8+ characters)" : "Password"} value={pw} onChange={(e) => setPw(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()} />
      )}
      <button className="cta full" onClick={submit} disabled={busy}>
        {mode === "signup" ? "Create account" : mode === "login" ? "Log in" : "Send reset link"}
      </button>
      {mode === "signup" && <p className="muted" style={{ margin: 0 }}>Next you'll pick fan or model. Models verify their ID before posting.</p>}
      {mode === "login" && (
        <div className="row"><button className="muted" onClick={() => setMode("reset")}>Forgot password?</button>
          <button className="muted" onClick={magic}>Email me a link instead</button></div>
      )}
      {mode === "reset" && <button className="muted" onClick={() => setMode("login")}>Back to log in</button>}
      {msg && <p style={{ textAlign: "center" }}>{msg}</p>}
    </div>
  );
}
