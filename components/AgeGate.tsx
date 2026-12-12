"use client";
import Logo from "@/components/Logo";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const KEY = "sd_age_ok_v1";

function age(dob: string) {
  const d = new Date(dob), n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
  return a;
}

/**
 * Every visitor confirms 18+ before seeing anything. Buyers self-attest with DOB.
 * Models additionally pass a government ID check in /onboarding before they can post or go live.
 * NOTE: some US states / countries require stronger age assurance for viewers. Check before launch.
 */
export default function AgeGate() {
  const path = usePathname();
  const [ok, setOk] = useState(true);
  const [dob, setDob] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => setOk(localStorage.getItem(KEY) === "1"), []);
  // Policy pages stay readable without the gate (payment processors and reporters need them).
  if (ok || path?.startsWith("/legal")) return null;

  const submit = () => {
    if (!dob) return setErr("Enter your date of birth");
    if (age(dob) < 18) return setErr("You must be 18 or older to use Streamfeet.");
    if (!agree) return setErr("Please accept the terms");
    localStorage.setItem(KEY, "1");
    setOk(true);
  };
  return (
    <div className="gate" role="dialog" aria-modal="true">
      <Logo />
      <h1 style={{ margin: 0 }}>18+ only</h1>
      <p className="muted" style={{ margin: 0 }}>
        This site has adult-oriented content. Confirm your age to continue.
      </p>
      <label className="muted">Date of birth</label>
      <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
      <label className="check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>I am 18 or older and agree to the <a href="/legal" target="_blank" rel="noreferrer">Terms, Community Guidelines and policies</a>.</span>
      </label>
      {err && <div style={{ color: "var(--live)", fontSize: 14 }}>{err}</div>}
      <button className="cta full" onClick={submit}>Enter</button>
      <a className="muted" href="https://www.google.com" style={{ textAlign: "center" }}>I'm under 18, leave</a>
    </div>
  );
}
