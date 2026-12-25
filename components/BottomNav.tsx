"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function BottomNav({ meHandle }: { meHandle?: string }) {
  const p = usePathname();
  const [dots, setDots] = useState({ messages: false, live: false });
  // Dots follow Settings > Notifications. Refreshed on each screen change and every 30 seconds.
  useEffect(() => {
    if (!meHandle) return;
    const load = () => { if (!document.hidden) fetch("/api/badges").then((r) => (r.ok ? r.json() : null)).then((d) => d && setDots(d)).catch(() => {}); };
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [p, meHandle]);
  return (
    <nav className="nav">
      <Link href="/" aria-label="Home" title="Home" className={p === "/" ? "on" : ""}><span className="ico" aria-hidden="true">🏠</span></Link>
      <Link href="/search" aria-label={`Explore${dots.live ? ", someone is live" : ""}`} title="Explore" className={p === "/search" || p.startsWith("/tag/") || p.startsWith("/p/") ? "on" : ""}>
        <span className="ico" aria-hidden="true">🔍</span>{dots.live && <i className="nav-dot" />}</Link>
      <Link href="/inbox" aria-label={`Messages${dots.messages ? ", unread" : ""}`} title="Messages" className={p.startsWith("/inbox") ? "on" : ""}>
        <span className="ico" aria-hidden="true">📬</span>{dots.messages && <i className="nav-dot" />}</Link>
      <Link href="/live/go" aria-label="Go live"><span className="golive-btn">+</span></Link>
      <Link href="/wallet" aria-label="Cash out" title="Cash out" className={p === "/wallet" ? "on" : ""}><span className="ico" aria-hidden="true">💰</span></Link>
      <Link href={meHandle ? `/u/${meHandle}` : "/login"} aria-label="Profile" title="Profile" className={p.startsWith("/u/") || p.startsWith("/settings") ? "on" : ""}><span className="ico" aria-hidden="true">👤</span></Link>
    </nav>
  );
}
