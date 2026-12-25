"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Art";

type Conv = { id: string; other: { id: string; handle: string; displayName: string; avatarUrl?: string | null; avatarHue?: number; creator?: boolean };
  last: string; lastMine: boolean; at: string; unread: number; error?: string };

function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

/** Instagram-style inbox: newest chats first, bold + dot when unread. */
export default function Inbox() {
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [q, setQ] = useState("");
  const [who, setWho] = useState<"all" | "creators" | "fans">("all");
  const [err, setErr] = useState("");
  useEffect(() => {
    const load = () => fetch("/api/messages").then((r) => r.json()).then((j) => (Array.isArray(j) ? setConvs(j) : setErr(j.error)));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);
  if (err) return <div className="page"><h1>Messages</h1><p>{err}</p><Link href="/login?next=/inbox" className="cta">Log in</Link></div>;
  const shown = (convs ?? []).filter((c) => who === "all" || !!c.other.creator === (who === "creators")).filter((c) => !q || c.other.handle.includes(q.toLowerCase()) || c.other.displayName.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page">
      <h1>Messages</h1>
      <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      {!!convs?.length && <div className="chips">{([["all", "All"], ["creators", "Creators"], ["fans", "Fans"]] as const).filter(([k]) => k !== "fans" || convs.some((c) => !c.other.creator))
        .map(([k, label]) => <button key={k} className={who === k ? "on" : ""} aria-pressed={who === k} onClick={() => setWho(k)}>{label}</button>)}</div>}
      {!convs && <p className="muted">Loading…</p>}
      {convs?.length === 0 && <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>No messages yet. Tap <b>Message</b> on a creator's profile to start a chat.</p>}
      {!!convs?.length && shown.length === 0 && <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>{who === "creators" ? "No chats with creators yet. Find one in Explore and tap Message." : "No chats found."}</p>}
      <div style={{ marginTop: 8 }}>
        {shown.map((c) => (
          <Link key={c.id} href={`/inbox/${c.id}`} className="conv">
            <Avatar name={c.other.displayName} hue={c.other.avatarHue ?? hue(c.other.id)} url={c.other.avatarUrl} size={52} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: c.unread ? 800 : 600 }}>{c.other.displayName}</div>
              <div className="conv-last" style={{ color: c.unread ? "var(--text)" : "var(--muted)", fontWeight: c.unread ? 700 : 400 }}>
                {c.lastMine ? "You: " : ""}{c.last} · {ago(c.at)}
              </div>
            </div>
            {c.unread > 0 && <span className="dot" aria-label={`${c.unread} unread`} />}
          </Link>
        ))}
      </div>
    </div>
  );
}
