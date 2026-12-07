"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BottomNav({ meHandle }: { meHandle?: string }) {
  const p = usePathname();
  return (
    <nav className="nav">
      <Link href="/" className={p === "/" ? "on" : ""}><span className="ico">⌂</span>Home</Link>
      <Link href="/inbox" className={p.startsWith("/inbox") ? "on" : ""}><span className="ico">✉</span>Inbox</Link>
      <Link href="/live/go" aria-label="Go live"><span className="golive-btn">+</span></Link>
      <Link href="/wallet" className={p === "/wallet" ? "on" : ""}><span className="ico">$</span>Wallet</Link>
      <Link href={meHandle ? `/u/${meHandle}` : "/login"} className={p.startsWith("/u/") ? "on" : ""}><span className="ico">☺</span>Profile</Link>
    </nav>
  );
}
