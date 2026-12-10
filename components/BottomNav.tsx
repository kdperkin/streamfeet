"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BottomNav({ meHandle }: { meHandle?: string }) {
  const p = usePathname();
  return (
    <nav className="nav">
      <Link href="/" aria-label="Home" title="Home" className={p === "/" ? "on" : ""}><span className="ico" aria-hidden="true">🏠</span></Link>
      <Link href="/inbox" aria-label="Messages" title="Messages" className={p.startsWith("/inbox") ? "on" : ""}><span className="ico" aria-hidden="true">📬</span></Link>
      <Link href="/live/go" aria-label="Go live"><span className="golive-btn">+</span></Link>
      <Link href="/wallet" aria-label="Cash out" title="Cash out" className={p === "/wallet" ? "on" : ""}><span className="ico" aria-hidden="true">💰</span></Link>
      <Link href={meHandle ? `/u/${meHandle}` : "/login"} aria-label="Profile" title="Profile" className={p.startsWith("/u/") ? "on" : ""}><span className="ico" aria-hidden="true">👤</span></Link>
    </nav>
  );
}
