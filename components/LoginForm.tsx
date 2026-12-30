"use client";
import Logo from "@/components/Logo";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { afterLogin, safeNext } from "@/lib/safe-next";

/** Sign up / log in with email + password (or a one-time email link). New accounts go to /onboarding. */
export default function LoginForm() {
  const [mode, setMode] = useState<"signup" | "login" | "reset">("signup");
  const [referral, setReferral] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const demo = !process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cb = (next?: string) => `${location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  /** Opens the right page once signed in. New accounts have no profile yet. */
  const enter = async (sb: ReturnType<typeof supabaseBrowser>) => {
    const { data: { user } } = await sb.auth.getUser();
    const { data: p } = user ? await sb.from("profiles").select("id").eq("id", user.id).maybeSingle() : { data: null };
    location.href = afterLogin(!!p, safeNext(new URLSearchParams(location.search).get("next")));
  };

  // Messages after an email link (see /auth/callback and /auth/confirm)
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("ref") ?? "";
    if (/^[a-z0-9][a-z0-9_-]{2,39}$/.test(code)) setReferral(code);
    const q = new URLSearchParams(location.search), n = q.get("notice");
    if (q.get("next") && n !== "buy") setMode("login"); // sent here from a members-only page
    if (n === "setup") { setMode("login"); setMsg("Log in or create your account first, then you'll set up your profile."); }
    if (n === "confirmed") { setMode("login"); setMsg("Your email is confirmed. Log in with your email and password."); }
    if (n === "buy") setMsg("Log in or create a free account to buy. You'll come right back.");
    if (n === "link-expired") { setMode("login"); setMsg("That email link was already used or expired. Try logging in. If your email isn't confirmed yet, sign up again to get a new link."); }
  }, []);

  const submit = async () => {
    setMsg("");
    if (demo) return setMsg("Demo mode: accounts are off. You're browsing as a sample model.");
    if (mode !== "reset" && email.trim().toUpperCase() === "CFO") {
      setBusy(true);
      const response = await fetch("/api/affiliate/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: email.trim(), password: pw }),
      }).catch(() => null);
      setBusy(false);
      if (response?.ok) { location.href = "/affiliate"; return; }
      return setMsg(response?.status === 401 ? "Wrong username or password." : "Affiliate sign-in unavailable.");
    }
    // Other username logins use the existing CEO endpoint.
    if (mode !== "reset" && email.trim() && !email.includes("@")) {
      setBusy(true);
      const j = await fetch("/api/ceo/login", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: email, password: pw }) }).then((r) => r.json()).catch(() => ({ error: "Couldn't reach the server" }));
      if (j.ok) { location.href = "/ceo"; return; }
      setBusy(false);
      return setMsg(j.error === "Wrong username or password" ? "Wrong username or password. Fans and creators log in with their email." : j.error);
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) return setMsg("Enter a valid email");
    const fix = emailTypo(email);
    if (fix && mode !== "login") { setEmail(fix); return setMsg(`Did you mean ${fix}? We fixed it. Tap the button again.`); }
    const sb = supabaseBrowser();
    setBusy(true);
    try {
      if (mode === "reset") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: cb("/settings/password") });
        return setMsg(error ? error.message : "Check your email for a reset link.");
      }
      if (pw.length < 8) return setMsg("Password must be at least 8 characters");
      if (mode === "signup") {
        // No email step: the server creates a confirmed account, then we log in (see /api/auth/signup).
        const r = await fetch("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: pw, referral }) });
        const j = await r.json().catch(() => ({}));
        if (j.error === "exists") {
          // Same email and password as before: just log them in.
          setMode("login");
          const { error } = await sb.auth.signInWithPassword({ email, password: pw });
          if (!error) return await enter(sb);
          return setMsg("You already have an account with this email. Type its password to log in, or tap Forgot password.");
        }
        if (j.error) return setMsg(j.error);
        if (j.ok) {
          const { error } = await sb.auth.signInWithPassword({ email, password: pw });
          if (error) return setMsg("Account created. Log in to continue.");
          return await enter(sb);
        }
        // j.useEmail: the email step is switched back on
        const { data, error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: cb(), data: referral ? { sf_ref: referral } : {} } });
        if (error) return setMsg(/rate limit|security purposes/i.test(error.message)
          ? "Too many emails just now. Wait a minute and try again." : error.message);
        // Supabase returns a user with no identities when the email is already registered
        if (data.user && data.user.identities?.length === 0) { setMode("login"); return setMsg("You already have an account. Log in instead."); }
        if (!data.session) return setMsg("Check your email (and spam folder) for the confirmation link, then come back and log in.");
        location.href = "/onboarding";
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) return setMsg(/confirm/i.test(error.message)
          ? "Confirm your email first. Check your inbox and spam folder for the link." : "Wrong email or password");
        await enter(sb);
      }
    } catch { setMsg("Couldn't reach the server. Check your connection and try again."); }
    finally { setBusy(false); }
  };
  const magic = async () => {
    if (demo) return setMsg("Demo mode: accounts are off.");
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { emailRedirectTo: cb(), data: referral ? { sf_ref: referral } : {} } });
    setMsg(error ? error.message : "Check your email for a sign-in link.");
  };

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "center" }}><Logo /></div>
      {referral && mode !== "reset" && <div className="muted">
        Creator invitation · {referral}. If you join through an active link, your referrer can see your handle, signup date and earnings.
        {" "}<a href="/login">Join without referral</a>
      </div>}
      {mode !== "reset" && (
        <div className="tabs" style={{ margin: 0 }}>
          <button className={mode === "signup" ? "on" : ""} onClick={() => setMode("signup")}>Create account</button>
          <button className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>Log in</button>
        </div>
      )}
      {mode === "reset" && <h1>Reset password</h1>}
      <input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="username" placeholder="Email or username" value={email} onChange={(e) => setEmail(e.target.value)} />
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

/** Catches common email typos (gmail.con, gmial.com, yahoo.co) before an account is made with them. */
function emailTypo(email: string): string | null {
  const [user, domain] = email.trim().toLowerCase().split("@");
  if (!user || !domain) return null;
  const fixes: Record<string, string> = {
    "gmail.con": "gmail.com", "gmail.co": "gmail.com", "gmail.cm": "gmail.com", "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gamil.com": "gmail.com", "gmail.om": "gmail.com",
    "yahoo.con": "yahoo.com", "yahoo.co": "yahoo.com", "yaho.com": "yahoo.com", "hotmail.con": "hotmail.com", "hotmial.com": "hotmail.com",
    "icloud.con": "icloud.com", "iclod.com": "icloud.com", "outlook.con": "outlook.com", "aol.con": "aol.com",
  };
  if (fixes[domain]) return `${user}@${fixes[domain]}`;
  if (domain.endsWith(".con")) return `${user}@${domain.slice(0, -4)}.com`;
  return null;
}
