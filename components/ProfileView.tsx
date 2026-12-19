"use client";
import Link from "next/link";
import { useState } from "react";
import type { Model, Photo, Stream } from "@/lib/types";
import { money } from "@/lib/types";
import { artBg, Avatar } from "./Art";
import ReportSheet from "./ReportSheet";

function expiresIn(iso?: string) {
  if (!iso) return "";
  const ms = Date.parse(iso) - Date.now();
  const d = Math.floor(ms / 86400_000), h = Math.floor((ms % 86400_000) / 3600_000);
  return d > 0 ? `${d}d ${h}h left` : `${h}h left`;
}

export default function ProfileView({ model, photos, live, replays, demo, isMe }:
  { model: Model; photos: Photo[]; live?: Stream; replays: Stream[]; demo: boolean; isMe?: boolean }) {
  const [tab, setTab] = useState<"photos" | "replays">("photos");
  const [report, setReport] = useState(false);
  const [playing, setPlaying] = useState<Stream | null>(null);
  const sampleOnly = model.mockup && !demo; // mockup profile on the live site: nothing to message, report or buy

  return (
    <div className="page">
      <div className="row"><Link href="/">‹ Back</Link>{isMe ? <Link href="/settings" aria-label="Settings">⚙</Link> : sampleOnly ? <span /> : <button onClick={() => setReport(true)} aria-label="Report or block">⋯</button>}</div>
      <div className="prof-head">
        <Avatar name={model.displayName} hue={model.avatarHue} url={model.avatarUrl} live={!!live} />
        <div style={{ fontWeight: 800, fontSize: 18 }}>{model.displayName}</div>
        <div className="muted">@{model.handle} {model.verified && <span className="badge-ok">✓ 18+ ID verified</span>}{model.mockup && <span className="badge-mock">Mockup profile</span>}</div>
        <div style={{ fontSize: 14 }}>{model.bio}</div>
        {sampleOnly && <p className="muted" style={{ fontSize: 13 }}>This is a sample profile to show how Streamfeet looks. It is not a real creator.</p>}
        {!isMe && !sampleOnly && (
          <div style={{ display: "flex", gap: 8 }}>
            <button className="cta ghost" onClick={async () => {
              const j = await fetch("/api/messages/start", { method: "POST", headers: { "content-type": "application/json" },
                body: JSON.stringify({ userId: model.id }) }).then((r) => r.json());
              if (j.id) location.href = `/inbox/${j.id}`; else alert(j.error ?? "Can't message right now");
            }}>Message</button>
          </div>
        )}
        {isMe && (
          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/settings" className="cta ghost">Edit profile</Link>
            <Link href="/upload" className="cta ghost">+ Photo</Link>
            <Link href="/live/go" className="cta">Go live</Link>
          </div>
        )}
      </div>
      {live && (
        <Link href={`/live/${live.id}`} className="banner">
          <span className="live-pill" style={{ background: "#fff", color: "var(--live)" }}>● LIVE</span>{live.title || "Live now"}{live.access === "paid" ? ` · 🔒 ${money(live.priceCents ?? 0)}` : ""} ›
        </Link>
      )}
      <div className="tabs">
        <button className={tab === "photos" ? "on" : ""} onClick={() => setTab("photos")}>Photos {photos.length}</button>
        <button className={tab === "replays" ? "on" : ""} onClick={() => setTab("replays")}>Lives (7 days) {replays.length}</button>
      </div>
      {tab === "photos" && (
        <div className="grid">
          {photos.map((p) => (
            <div key={p.id} className="tile" style={{ background: artBg(p.hue) }}>
              {p.previewUrl ? <img src={p.previewUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                : <span style={{ filter: "blur(8px)" }}>🦶</span>}
              <div className="lock">{p.sample ? <span>Sample</span> : <><span>🔒 {money(p.priceCents)}</span><span>♥ {p.likes}</span></>}</div>
            </div>
          ))}
        </div>
      )}
      {tab === "replays" && (
        <>
          <p className="muted" style={{ margin: "10px 0" }}>Past lives stay here for 7 days, then disappear automatically.</p>
          <div className="grid">
            {replays.map((s) => (
              <button key={s.id} className="tile" style={{ background: artBg(s.hue) }} onClick={() => setPlaying(s)}>
                <span>▶</span>
                <span className="exp">⏳ {expiresIn(s.expiresAt)}{s.access === "paid" ? ` · 🔒 ${money(s.priceCents ?? 0)}` : ""}</span>
                <div className="lock"><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</span></div>
              </button>
            ))}
          </div>
          {replays.length === 0 && <p className="muted">No lives in the last 7 days.</p>}
        </>
      )}
      {playing && (
        <>
          <div className="sheet-bg" onClick={() => setPlaying(null)} />
          <div className="sheet">
            <h3>{playing.title}</h3>
            {demo
              ? <div className="tile" style={{ background: artBg(playing.hue), borderRadius: 12, aspectRatio: "9/16", maxHeight: 400, margin: "0 auto" }}>▶</div>
              : <video src={`/api/replay/${playing.id}`} controls playsInline autoPlay style={{ width: "100%", maxHeight: "60dvh", borderRadius: 12, background: "#000" }} />}
            <p className="muted" style={{ textAlign: "center" }}>Expires in {expiresIn(playing.expiresAt)}</p>
          </div>
        </>
      )}
      {report && <ReportSheet targetType="profile" targetId={model.id} userId={model.id} onClose={() => setReport(false)} />}
    </div>
  );
}
