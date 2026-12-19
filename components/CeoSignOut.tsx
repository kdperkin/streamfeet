"use client";
export default function CeoSignOut() {
  return <button className="cta ghost" style={{ marginTop: 0 }} onClick={async () => { await fetch("/api/ceo/logout", { method: "POST" }); location.href = "/ceo/login"; }}>Sign out</button>;
}
