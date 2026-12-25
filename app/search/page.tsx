"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Art";
import type { SearchHit } from "@/lib/data";

const RECENT = "sf_recent_searches";
const readRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) ?? "[]"); } catch { return []; } };

/** Find a model by name, username or bio. Empty search shows everyone, live models first. */
export default function Search() {
  const [q, setQ] = useState("");
  const [live, setLive] = useState(false);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [err, setErr] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const seq = useRef(0);

  useEffect(() => { setRecent(readRecent()); }, []);
  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const j = await fetch(`/api/search?q=${encodeURIComponent(q)}${live ? "&live=1" : ""}`).then((r) => r.json()).catch(() => ({ error: "No connection. Try again." }));
      if (n !== seq.current) return; // a newer search already started
      if (Array.isArray(j)) { setHits(j); setErr(""); } else { setHits([]); setErr(j.error); }
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, live]);

  const saveRecent = (list: string[]) => { setRecent(list); try { localStorage.setItem(RECENT, JSON.stringify(list)); } catch { /* private mode */ } };
  const remember = () => { const t = q.trim(); if (t) saveRecent([t, ...recent.filter((x) => x !== t)].slice(0, 8)); };

  return (
    <div className="page">
      <h1>Search models</h1>
      <div className="search-box">
        <span aria-hidden="true">🔍</span>
        <input type="search" aria-label="Search models" placeholder="Name, @username or keyword" value={q} maxLength={50}
          autoCapitalize="none" autoCorrect="off" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { remember(); e.currentTarget.blur(); } }} />
        {q && <button onClick={() => setQ("")} aria-label="Clear search">✕</button>}
      </div>
      <div className="chips">
        <button className={live ? "" : "on"} aria-pressed={!live} onClick={() => setLive(false)}>All models</button>
        <button className={live ? "on" : ""} aria-pressed={live} onClick={() => setLive(true)}>Live now</button>
      </div>

      {!q && !live && recent.length > 0 && (
        <>
          <div className="row"><h2 style={{ margin: 0 }}>Recent</h2><button className="muted tap" onClick={() => saveRecent([])}>Clear all</button></div>
          <div className="chips">{recent.map((r) => <button key={r} onClick={() => setQ(r)}>{r}</button>)}</div>
        </>
      )}

      {!hits && <p className="muted">Loading…</p>}
      {err && <p role="alert">{err}</p>}
      {hits?.length === 0 && !err && (
        <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>
          {q ? <>No models match “{q}”.</> : live ? "Nobody is live right now." : "No models yet."}</p>
      )}
      {hits?.map(({ model: m, liveId, posts }) => (
        <div key={m.id} className="conv">
          <Link href={`/u/${m.handle}`} onClick={remember} className="hit">
            <Avatar name={m.displayName} hue={m.avatarHue} url={m.avatarUrl} live={!!liveId} size={52} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="conv-last" style={{ fontWeight: 700 }}>{m.displayName} {m.verified && <span className="badge-ok" title="18+ ID verified">✓</span>}{m.mockup && <span className="badge-mock">Mockup</span>}</div>
              <div className="muted conv-last">@{m.handle} · {posts} {posts === 1 ? "post" : "posts"}</div>
              {m.bio && <div className="muted conv-last">{m.bio}</div>}
            </div>
          </Link>
          {liveId && <Link href={`/live/${liveId}`} className="live-pill" aria-label={`Watch ${m.displayName} live`}>● LIVE</Link>}
        </div>
      ))}
    </div>
  );
}
