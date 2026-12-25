"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export type Post = { id: string; caption: string; price_cents: number; status: string; likes_count: number };
export type Me = {
  error?: string; needsOnboarding?: boolean; demo?: boolean; email: string; handle: string; displayName: string; bio: string;
  avatarUrl: string | null; role: string; idStatus: string; consented: boolean;
  payoutMethod: string | null; payoutDestination: string | null; payoutConnected?: boolean; photos: Post[];
};
export const send = (url: string, body: unknown, method = "POST"): Promise<any> =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json())
    .catch(() => ({ error: "No connection. Try again." }));

/** The signed-in person. Sends people without a profile to onboarding. */
export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    fetch("/api/me").then((r) => r.json()).then((m: Me) => {
      if (m.needsOnboarding) { location.href = "/onboarding"; return; }
      setMe(m);
    }).catch(() => setMe({ error: "No connection. Try again." } as Me));
  }, []);
  return [me, setMe] as const;
}

export function Head({ title, back }: { title: string; back: string }) {
  return <div className="set-head"><Link href={back} aria-label="Back">‹</Link><h1>{title}</h1><span /></div>;
}
export function Row({ icon, label, sub, value, href }: { icon: string; label: string; sub?: string; value?: string; href: string }) {
  return (
    <Link href={href} className="set-row"><span className="i" aria-hidden="true">{icon}</span>
      <span className="t">{label}{sub && <small>{sub}</small>}</span>{value && <span className="v">{value}</span>}<span className="v" aria-hidden="true">›</span></Link>
  );
}
export function Toggle({ label, sub, on, disabled, onChange }: { label: string; sub?: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="set-row"><span className="t">{label}{sub && <small>{sub}</small>}</span>
      <input type="checkbox" role="switch" className="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /></label>
  );
}
