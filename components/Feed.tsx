"use client";
import Link from "next/link";
import { createContext, useContext, useRef, useState } from "react";
import type { FeedItem } from "@/lib/types";
import { money } from "@/lib/types";
import { artBg, Avatar } from "./Art";
import { saveFollow } from "./FollowButton";
import Caption from "./Caption";
import ReportSheet from "./ReportSheet";
import ShareSheet from "./ShareSheet";
import Logo from "./Logo";
import { usePayMethods } from "@/lib/usePayMethods";
import { signInToBuy } from "@/lib/signin";

const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K` : String(n));

/** Who I follow, shared by every slide so one tap on + updates all of that creator's posts. null = no + button.
 *  canShare = I'm a verified creator. Fans don't get a Share button. */
const Follows = createContext<{ ids: string[] | null; follow: (id: string) => void; canShare?: boolean; meId?: string }>({ ids: null, follow: () => {} });

/** The creator's picture, with TikTok's small + to follow them. Unfollow from their profile. */
function Face({ model, live, sample }: { model: FeedItem["model"]; live?: boolean; sample?: boolean }) {
  const { ids, follow } = useContext(Follows);
  return (
    <div className="face">
      <Link href={`/u/${model.handle}`}><Avatar name={model.displayName} hue={model.avatarHue} url={model.avatarUrl} live={live} /></Link>
      {ids && !sample && !ids.includes(model.id) && <button className="follow-plus" aria-label={`Follow ${model.displayName}`} onClick={() => follow(model.id)}>+</button>}
    </div>
  );
}

export default function Feed({ items, followed, following, meId, canShare, single }:
  { items: FeedItem[]; followed: FeedItem[]; following: string[] | null; meId?: string; canShare?: boolean; single?: boolean }) {
  const [tab, setTab] = useState<"all" | "live" | "following">("all");
  const [ids, setIds] = useState(following);
  const follow = async (id: string) => {
    setIds((x) => [id, ...(x ?? [])]);
    if (await saveFollow(id, true)) setIds((x) => (x ?? []).filter((y) => y !== id));
  };
  // Creators followed a moment ago show from what's already loaded
  const key = (i: FeedItem) => (i.kind === "photo" ? i.photo.id : i.stream.id);
  const have = new Set(followed.map(key));
  const mine = [...followed, ...items.filter((i) => !have.has(key(i)) && ids?.includes(i.model.id))];
  const shown = tab === "live" ? items.filter((i) => i.kind === "live") : tab === "following" ? mine : items;
  return (
    <Follows.Provider value={{ ids: ids && meId ? [...ids, meId] : ids, follow, canShare, meId }}>
    <div className="feed">
      {single ? <button className="back-btn" aria-label="Back" onClick={() => (history.length > 1 ? history.back() : (location.href = "/search"))}>‹</button> : <>
      <div className="brand-bar"><Logo small /></div>
      <div className={`top-tabs${ids ? " three" : ""}`} style={{ position: "fixed", maxWidth: 480, margin: "0 auto" }}>
        <button className={tab === "live" ? "on" : ""} onClick={() => setTab("live")}>Live</button>
        {ids && <button className={tab === "following" ? "on" : ""} onClick={() => setTab("following")}>Following</button>}
        <button className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>Discover</button>
      </div></>}
      {shown.map((it) => it.kind === "photo"
        ? <PhotoSlide key={it.photo.id} item={it} />
        : <LiveSlide key={it.stream.id} item={it} />)}
      {shown.length === 0 && <div className="slide" style={{ display: "grid", placeItems: "center" }}><p className="muted">{tab === "following" ? "Nothing here yet. Tap + on a creator to follow them." : "Nobody is live right now."}</p></div>}
    </div>
    </Follows.Provider>
  );
}

function PhotoSlide({ item }: { item: Extract<FeedItem, { kind: "photo" }> }) {
  const { photo, model } = item;
  const { canShare, meId } = useContext(Follows);
  const [share, setShare] = useState(false);
  const [liked, setLiked] = useState(!!photo.liked);
  const [likes, setLikes] = useState(photo.likes);
  const [unlocked, setUnlocked] = useState(false);
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number }[]>([]);
  const [report, setReport] = useState(false);
  const pay = usePayMethods();
  const lastTap = useRef(0);

  const like = (on: boolean) => {
    if (on === liked) return;
    setLiked(on); setLikes((n) => n + (on ? 1 : -1));
    if (photo.sample) return; // mockup post: like stays on this screen only
    fetch("/api/like", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "photo", id: photo.id, liked: on }) });
  };
  const onTap = (e: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const id = now;
      setBursts((b) => [...b, { id, x: e.clientX - r.left, y: e.clientY - r.top }]);
      setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 800);
      like(true);
    }
    lastTap.current = now;
  };
  const buy = async (provider?: "paypal") => {
    const r = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ photoId: photo.id, provider }) });
    if (r.status === 401) return signInToBuy();
    const j = await r.json();
    if (j.url) location.href = j.url; else if (j.unlocked) setUnlocked(true); else alert(j.error);
  };

  return (
    <section className="slide" onClick={onTap}>
      <div className={`art${unlocked ? "" : " locked"}`} style={{ background: artBg(photo.hue) }}>
        {photo.previewUrl ? <img src={photo.previewUrl} alt="" /> : <span>🦶</span>}
      </div>
      <div className="shade" />
      {bursts.map((b) => <span key={b.id} className="burst" style={{ left: b.x, top: b.y }}>♥</span>)}
      <div className="rail" onClick={(e) => e.stopPropagation()}>
        <Face model={model} sample={photo.sample} />
        <button onClick={() => like(!liked)}><span className={`big${liked ? " liked" : ""}`}>♥</span>{k(likes)}</button>
        {canShare && !photo.sample && model.id !== meId && <button onClick={() => setShare(true)}><span className="big">↗</span>Share</button>}
        {!photo.sample && <button onClick={() => setReport(true)}><span className="big">⋯</span></button>}
      </div>
      <div className="meta" onClick={(e) => e.stopPropagation()}>
        {photo.sharedBy && <div className="shared-by">↻ Shared by <Link href={`/u/${photo.sharedBy.handle}`} className="hash">@{photo.sharedBy.handle}</Link>{photo.sharedBy.note && <>: “{photo.sharedBy.note}”</>}</div>}
        <Link href={`/u/${model.handle}`} className="handle">@{model.handle} {model.verified && <span className="badge-ok">✓ 18+ ID</span>}{model.mockup && <span className="badge-mock">Mockup</span>}</Link>
        <div className="cap"><Caption text={photo.caption} mentions={photo.mentions} /></div>
        {photo.sample
          ? <span className="cta ghost">Sample post · not for sale</span>
          : unlocked
          ? <span className="cta ghost">Unlocked ✓</span>
          : <>
              <button className="cta" onClick={() => buy()}>🔓 Unlock {money(photo.priceCents)}</button>
              {pay.paypal && <button className="cta ghost" onClick={() => buy("paypal")}>Pay with PayPal</button>}
            </>}
      </div>
      {share && <ShareSheet target={model} photo={photo} onClose={() => setShare(false)} />}
      {report && <ReportSheet targetType="photo" targetId={photo.id} userId={model.id} onClose={() => setReport(false)} />}
    </section>
  );
}

function LiveSlide({ item }: { item: Extract<FeedItem, { kind: "live" }> }) {
  const { stream, model } = item;
  return (
    <section className="slide">
      <Link href={`/live/${stream.id}`} className="art" style={{ background: artBg(stream.hue) }}>
        <span style={{ animation: "fadein 1s infinite alternate" }}>💅</span>
      </Link>
      <div className="shade" />
      <div className="live-top"><span className="live-pill">● LIVE</span>{stream.viewers !== undefined && <span className="pill">👁 {k(stream.viewers)}</span>}{stream.access === "paid" && <span className="pill">🔒 {money(stream.priceCents ?? 0)}</span>}</div>
      <div className="rail">
        <Face model={model} live />
        <span style={{ display: "flex", flexDirection: "column", alignItems: "center", fontSize: 12, fontWeight: 600 }}>
          <span className="big" style={{ fontSize: 32 }}>♥</span>{k(stream.likes)}</span>
      </div>
      <div className="meta">
        <div className="handle">@{model.handle} {model.verified && <span className="badge-ok">✓ 18+ ID</span>}{model.mockup && <span className="badge-mock">Mockup</span>}</div>
        <div className="cap">{stream.title}</div>
        <Link href={`/live/${stream.id}`} className="cta">{stream.access === "paid" ? `🔒 Join for ${money(stream.priceCents ?? 0)}` : "▶ Join live"}</Link>
      </div>
    </section>
  );
}
