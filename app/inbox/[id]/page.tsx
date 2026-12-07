"use client";
import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Art";
import ReportSheet from "@/components/ReportSheet";
import { supabaseBrowser } from "@/lib/supabase/client";

type Msg = { id: string; mine: boolean; body: string; at: string; read?: boolean };
type Other = { id: string; handle: string; displayName: string; avatarUrl?: string | null; avatarHue?: number };
const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** One chat. New messages arrive live (Supabase Realtime) with a slow poll as backup. */
export default function Chat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [other, setOther] = useState<Other | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [report, setReport] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const demo = !process.env.NEXT_PUBLIC_SUPABASE_URL;

  const load = () => fetch(`/api/messages/${id}`).then((r) => r.json()).then((j) => {
    if (j.error) return setErr(j.error);
    setOther(j.other); setMsgs(j.messages);
  });
  useEffect(() => {
    load();
    if (demo) return;
    const sb = supabaseBrowser();
    const ch = sb.channel(`conv:${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, () => load())
      .subscribe();
    const t = setInterval(load, 20000);
    return () => { sb.removeChannel(ch); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText(""); setErr("");
    const temp: Msg = { id: `t${Date.now()}`, mine: true, body, at: new Date().toISOString() };
    setMsgs((m) => [...m, temp]);
    const j = await fetch(`/api/messages/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body }) }).then((r) => r.json());
    if (j.error) { setErr(j.error); setMsgs((m) => m.filter((x) => x.id !== temp.id)); setText(body); }
  };

  if (err && !other) return <div className="page"><Link href="/inbox">‹ Messages</Link><p>{err}</p></div>;
  const lastMine = [...msgs].reverse().find((m) => m.mine);
  return (
    <div className="chat">
      <div className="chat-head">
        <Link href="/inbox" aria-label="Back" style={{ fontSize: 22 }}>‹</Link>
        {other && (
          <Link href={`/u/${other.handle}`} style={{ display: "flex", gap: 10, alignItems: "center", flex: 1 }}>
            <Avatar name={other.displayName} hue={other.avatarHue ?? hue(other.id)} url={other.avatarUrl} size={36} />
            <div><b>{other.displayName}</b><div className="muted">@{other.handle}</div></div>
          </Link>
        )}
        <button onClick={() => setReport(true)} aria-label="Report or block">⋯</button>
      </div>
      <div className="chat-body">
        {msgs.map((m, i) => {
          const showTime = i === 0 || Date.parse(m.at) - Date.parse(msgs[i - 1].at) > 30 * 60_000;
          return (
            <div key={m.id}>
              {showTime && <div className="chat-time">{new Date(m.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })} {time(m.at)}</div>}
              <div className={`bubble ${m.mine ? "mine" : "theirs"}`}>{m.body}</div>
            </div>
          );
        })}
        {lastMine?.read && <div className="seen">Seen</div>}
        <div ref={end} />
      </div>
      {err && <div className="muted" style={{ textAlign: "center", color: "var(--live)" }}>{err}</div>}
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input placeholder="Message…" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="send" disabled={!text.trim()}>Send</button>
      </form>
      {report && other && <ReportSheet targetType="profile" targetId={other.id} userId={other.id} onClose={() => setReport(false)} />}
    </div>
  );
}
