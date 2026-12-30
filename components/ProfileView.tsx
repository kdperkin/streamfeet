"use client";
import MediaViewer from "./MediaViewer";
import Link from "next/link";
import { useState } from "react";
import type { Model, Photo, Share, Stream } from "@/lib/types";
import { money } from "@/lib/types";
import { artBg, Avatar } from "./Art";
import FollowButton from "./FollowButton";
import ReportSheet from "./ReportSheet";
import ShareCard from "./ShareCard";
import ShareSheet from "./ShareSheet";


export default function ProfileView({ complimentary, model, photos, live, replays, demo, isMe, isFan, followers = null, following = false, shares = [], canShare, meId }:
  { complimentary?: boolean; model: Model; photos: Photo[]; live?: Stream; replays: Stream[]; demo: boolean; isMe?: boolean; isFan?: boolean; followers?: number | null; following?: boolean; shares?: Share[]; canShare?: boolean; meId?: string }) {
  const [tab, setTab] = useState<"photos" | "replays" | "shares">("photos");
  const [shout, setShout] = useState(false);
  const [open, setOpen] = useState<React.ComponentProps<typeof MediaViewer>["item"] | null>(null);
  const [report, setReport] = useState(false);
  const [playing, setPlaying] = useState<Stream | null>(null);
  const [count, setCount] = useState(followers ?? 0);
  const isCreator = model.verified || photos.length > 0 || (isMe && !isFan); // only creators can be followed
  const sampleOnly = model.mockup && !demo; // mockup profile on the live site: nothing to message, report or buy

  return (
    <div className="page">
      <div className="row"><Link href="/">‹ Back</Link>{isMe ? <Link href="/settings" aria-label="Settings">⚙</Link> : sampleOnly ? <span /> : <button onClick={() => setReport(true)} aria-label="Report or block">⋯</button>}</div>
      <div className="prof-head">
        <Avatar name={model.displayName} hue={model.avatarHue} url={model.avatarUrl} live={!!live} />
        <div style={{ fontWeight: 800, fontSize: 18 }}>{model.displayName}</div>
        <div className="muted">@{model.handle} {model.verified && <span className="badge-ok">✓ 18+ ID verified</span>}{model.mockup && <span className="badge-mock">Mockup profile</span>}</div>
        {followers !== null && !sampleOnly && isCreator && <div style={{ fontSize: 14 }}><b>{count.toLocaleString()}</b> <span className="muted">{count === 1 ? "follower" : "followers"}</span></div>}
        <div style={{ fontSize: 14 }}>{model.bio}</div>
        {sampleOnly && <p className="muted" style={{ fontSize: 13 }}>This is a sample profile to show how Streamfeet looks. It is not a real creator.</p>}
        {!isMe && !sampleOnly && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            {followers !== null && isCreator && <FollowButton creatorId={model.id} following={following} onChange={(on) => setCount((n) => n + (on ? 1 : -1))} />}
            <button className="cta ghost" onClick={async () => {
              const j = await fetch("/api/messages/start", { method: "POST", headers: { "content-type": "application/json" },
                body: JSON.stringify({ userId: model.id }) }).then((r) => r.json());
              if (j.id) location.href = `/inbox/${j.id}`; else alert(j.error ?? "Can't message right now");
            }}>Message</button>
            {canShare && model.verified && <button className="cta ghost" onClick={() => setShout(true)}>📣 Shout out</button>}
          </div>
        )}
        {isMe && (
          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/settings/edit" className="cta ghost">Edit profile</Link>
            {isFan ? <Link href="/dashboard" className="cta">My dashboard</Link> : <>
              <Link href="/upload" className="cta ghost">+ Photo / video</Link>
              <Link href="/live/go" className="cta">Go live</Link>
            </>}
          </div>
        )}
        {isMe && !isFan && <Link href="/creator" className="muted">Open creator studio ›</Link>}
      </div>
      {live && (
        <Link href={`/live/${live.id}`} className="banner">
          <span className="live-pill" style={{ background: "#fff", color: "var(--live)" }}>● LIVE</span>{live.title || "Live now"}{complimentary ? " · Included" : live.access === "paid" ? ` · 🔒 ${money(live.priceCents ?? 0)}` : ""} ›
        </Link>
      )}
      <div className="tabs">
        <button className={tab === "photos" ? "on" : ""} onClick={() => setTab("photos")}>Photos {photos.length}</button>
        <button className={tab === "replays" ? "on" : ""} onClick={() => setTab("replays")}>Lives {replays.length}</button>
        {shares.length > 0 && <button className={tab === "shares" ? "on" : ""} onClick={() => setTab("shares")}>Shout-outs {shares.length}</button>}
      </div>
      {tab === "photos" && (
        <div className="grid">
          {photos.map((p) => (
            <button key={p.id} className="tile" style={{ background: artBg(p.hue) }} disabled={p.sample}
              onClick={() => setOpen({ kind: "media", id: p.id, title: p.caption, priceCents: p.priceCents, isVideo: p.mediaType === "video", previewUrl: p.previewUrl })}>
              {p.previewUrl ? <img src={p.previewUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : <span style={{ filter: "blur(8px)" }}>🦶</span>}
              {p.mediaType === "video" && <span className="exp">▶ Video</span>}
              <div className="lock">{p.sample ? <span>Sample</span> : <><span>{complimentary ? "Included" : p.priceCents === 0 ? "Free" : `🔒 ${money(p.priceCents)}`}</span><span>♥ {p.likes}</span></>}</div>
            </button>
          ))}
        </div>
      )}
      {tab === "replays" && (
        <>
          <p className="muted" style={{ margin: "10px 0" }}>The creator's saved lives. Some are free, some are locked.</p>
          <div className="grid">
            {replays.map((s) => (
              <button key={s.id} className="tile" style={{ background: artBg(s.hue) }}
                onClick={() => demo ? setPlaying(s) : setOpen({ kind: "replay", id: s.id, title: s.title, priceCents: s.priceCents ?? 0, isVideo: true })}>
                <span>▶</span>
                <span className="exp">{complimentary ? "Included" : s.access === "paid" ? `🔒 ${money(s.priceCents ?? 0)}` : "Free"}</span>
                <div className="lock"><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</span></div>
              </button>
            ))}
          </div>
          {replays.length === 0 && <p className="muted">No saved lives yet.</p>}
        </>
      )}
      {tab === "shares" && <div style={{ marginTop: 12 }}>{shares.map((s) => <ShareCard key={s.id} share={s} meId={meId} demo={demo} />)}</div>}
      {shout && <ShareSheet target={model} onClose={() => setShout(false)} />}
      {playing && (
        <>
          <div className="sheet-bg" onClick={() => setPlaying(null)} />
          <div className="sheet">
            <h3>{playing.title}</h3>
            {demo
              ? <div className="tile" style={{ background: artBg(playing.hue), borderRadius: 12, aspectRatio: "9/16", maxHeight: 400, margin: "0 auto" }}>▶</div>
              : <video src={`/api/replay/${playing.id}`} controls playsInline autoPlay style={{ width: "100%", maxHeight: "60dvh", borderRadius: 12, background: "#000" }} />}
          </div>
        </>
      )}
      {open && <MediaViewer item={open} demo={demo} onClose={() => setOpen(null)} />}
      {report && <ReportSheet targetType="profile" targetId={model.id} userId={model.id} onClose={() => setReport(false)} />}
    </div>
  );
}
