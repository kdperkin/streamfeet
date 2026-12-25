"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Art";
import PostGrid, { type PostItem } from "@/components/PostGrid";
import ShareCard from "@/components/ShareCard";
import type { SearchHit } from "@/lib/data";
import type { Share, Tag } from "@/lib/types";

const RECENT = "sf_recent_searches";
const readRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) ?? "[]"); } catch { return []; } };
const getJson = (url: string) => fetch(url).then((r) => r.json()).catch(() => ({ error: "No connection. Try again." }));

type Tab = "posts" | "creators" | "tags" | "live";
const TABS: [Tab, string][] = [["posts", "For you"], ["creators", "Creators"], ["tags", "Hashtags"], ["live", "Live"]];
type Home = { posts: PostItem[]; shares: Share[]; tags: Tag[]; meId?: string };

/** Explore: every creator, every hashtag and the best posts. Same for fans and creators. */
export default function Explore() {
  const [tab, setTab] = useState<Tab>("posts");
  const [q, setQ] = useState("");
  const [home, setHome] = useState<Home | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [tags, setTags] = useState<Tag[] | null>(null);
  const [err, setErr] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    setRecent(readRecent());
    const t = new URLSearchParams(location.search).get("tab");
    if (TABS.some(([k]) => k === t)) setTab(t as Tab);
  }, []);
  // Coming back from a post or profile opens the same tab again
  const pick = (t: Tab) => { setTab(t); setErr(""); history.replaceState(null, "", t === "posts" ? "/search" : `/search?tab=${t}`); };
  const type = (v: string) => { setQ(v); if (v && tab === "posts") pick(v.startsWith("#") ? "tags" : "creators"); };

  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(async () => {
      if (tab === "posts" && home) return;
      const j = await getJson(tab === "posts" ? "/api/explore" : tab === "tags" ? `/api/explore?tags=1&q=${encodeURIComponent(q)}`
        : `/api/search?q=${encodeURIComponent(q)}${tab === "live" ? "&live=1" : ""}`);
      if (n !== seq.current) return; // a newer search already started
      setErr(j.error ?? "");
      if (tab === "posts") { if (!j.error) setHome(j); }
      else if (tab === "tags") setTags(j.tags ?? []);
      else setHits(Array.isArray(j) ? j : []);
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveRecent = (list: string[]) => { setRecent(list); try { localStorage.setItem(RECENT, JSON.stringify(list)); } catch { /* private mode */ } };
  const remember = () => { const t = q.trim(); if (t) saveRecent([t, ...recent.filter((x) => x !== t)].slice(0, 8)); };
  const people = tab === "creators" || tab === "live";
  const loading = !err && (tab === "posts" ? !home : tab === "tags" ? !tags : !hits);

  return (
    <div className="page">
      <h1>Explore</h1>
      <div className="search-box">
        <span aria-hidden="true">🔍</span>
        <input type="search" aria-label="Search creators and hashtags" placeholder="Search creators or #hashtags" value={q} maxLength={50}
          autoCapitalize="none" autoCorrect="off" onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { remember(); e.currentTarget.blur(); } }} />
        {q && <button onClick={() => setQ("")} aria-label="Clear search">✕</button>}
      </div>
      <div className="tabs explore-tabs">
        {TABS.map(([k, label]) => <button key={k} className={tab === k ? "on" : ""} aria-pressed={tab === k} onClick={() => { if (k === "posts") setQ(""); if (k !== tab) { setHits(null); pick(k); } }}>{label}</button>)}
      </div>

      {loading && <p className="muted">Loading…</p>}
      {err && <p role="alert">{err}</p>}

      {tab === "posts" && home && (
        <>
          {home.tags.length > 0 && <div className="tag-row">{home.tags.slice(0, 15).map((t) => <Link key={t.tag} href={`/tag/${t.tag}`}>#{t.tag}</Link>)}</div>}
          {home.shares.length > 0 && <><h2>Shout-outs</h2><div className="share-row">{home.shares.map((s) => <ShareCard key={s.id} share={s} meId={home.meId} />)}</div></>}
          <PostGrid items={home.posts} />
          {home.posts.length === 0 && <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>No posts yet.</p>}
        </>
      )}

      {tab === "tags" && tags?.map((t) => (
        <Link key={t.tag} href={`/tag/${t.tag}`} className="set-row" onClick={remember}><span className="i" aria-hidden="true">#</span>
          <span className="t"><b>{t.tag}</b><small>{t.posts ? `${t.posts} ${t.posts === 1 ? "post" : "posts"}` : "Sample posts"}</small></span><span className="v" aria-hidden="true">›</span></Link>
      ))}
      {tab === "tags" && tags?.length === 0 && !err && <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>{q ? <>No hashtags match “{q}”.</> : "No hashtags yet."}</p>}

      {tab === "creators" && !q && recent.length > 0 && (
        <>
          <div className="row" style={{ marginTop: 8 }}><h2 style={{ margin: 0 }}>Recent</h2><button className="muted tap" onClick={() => saveRecent([])}>Clear all</button></div>
          <div className="chips" style={{ marginTop: 0 }}>{recent.map((r) => <button key={r} onClick={() => type(r)}>{r}</button>)}</div>
        </>
      )}
      {people && hits?.length === 0 && !err && (
        <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>
          {q ? <>No creators match “{q}”.</> : tab === "live" ? "Nobody is live right now." : "No creators yet."}</p>
      )}
      {people && hits?.map(({ model: m, liveId, posts }) => (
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
