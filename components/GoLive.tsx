"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { applySettings, dec, EMPTY_ROOM, parseRoomState, type RoomState } from "@/lib/live-events";
import { money } from "@/lib/types";
import { GiftBox } from "./GiftIcon";
import GiftGoal from "./GiftGoal";
import { CommentBox, LiveChat, useLiveChat, type ChatLine } from "./LiveChat";
import LiveSettingsForm from "./LiveSettingsForm";
import { ScreenshotNotice } from "./ScreenGuard";
import { send } from "./SettingsUI";
import { GiftersSheet, TopGifters, useTopGifters } from "./TopGifters";
import { useLiveFx } from "./useLiveFx";

type Phase = "preview" | "starting" | "live" | "ended";

/**
 * The one-button studio. Model opens this on their phone, sees the selfie camera,
 * taps GO LIVE. If recording is set up it starts automatically and is kept while it fits in their plan's hours.
 */
export default function GoLive({ demo, recording, canPublish, handle }: { demo: boolean; recording: boolean; canPublish: boolean; handle: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewStream = useRef<MediaStream | null>(null);
  const roomRef = useRef<Room | null>(null);
  const [phase, setPhase] = useState<Phase>("preview");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [title, setTitle] = useState("");
  const [access, setAccess] = useState<"free" | "paid">("free");
  const [price, setPrice] = useState(5);
  const [liveId, setLiveId] = useState("");
  const [meId, setMeId] = useState("");
  const [state, setState] = useState<RoomState>(EMPTY_ROOM);
  const [settings, setSettings] = useState(false);
  const [notice, setNotice] = useState(true);
  const count = useRef({ peak: 0, comments: 0 }); // for the stats in the creator studio
  const [picked, setPicked] = useState<ChatLine | null>(null); // whose comment was tapped
  const [ranking, setRanking] = useState(false);
  const { lines, say, drop } = useLiveChat();
  const { list: gifters, counts, load: loadGifters, add: addGifter } = useTopGifters(phase === "live" || phase === "ended" ? liveId : "");
  const earned = gifters.reduce((n, g) => n + g.cents, 0) * 0.8; // creators keep 80%
  const activeStream = useRef(""); // the live that is open on the server right now, if any
  const [secs, setSecs] = useState(0);
  const [likes, setLikes] = useState(0);
  const [viewers, setViewers] = useState(0);
  const [err, setErr] = useState("");
  const { heart, toast, gift, layer } = useLiveFx();

  // Camera preview before going live
  useEffect(() => {
    if (phase !== "preview") return;
    let stopped = false;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        previewStream.current = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setErr("Allow camera access to go live."));
    return () => { stopped = true; previewStream.current?.getTracks().forEach((t) => t.stop()); };
  }, [facing, phase]);

  // Timer
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // Demo: fake audience
  useEffect(() => {
    if (!demo || phase !== "live") return;
    const a = setInterval(() => { heart(); setLikes((n) => n + 1); }, 600);
    const b = setInterval(() => { setViewers((v) => v + 1); if (Math.random() > .6) { gift("solemate", "heels"); addGifter("f2", "solemate", "heels"); }
      else if (Math.random() > .4) say({ from: "toefan22", fromId: "f1", text: "love the color 😍" }); else say({ from: "archlover", fromId: "f3", text: "", joined: true }); }, 3000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [demo, phase, heart, gift, say, addGifter]);

  /** Closes the live on the server so it never stays listed with nobody in it. The beacon still sends while the page is closing. */
  const closeStream = (leaving = false) => {
    const id = activeStream.current;
    if (!id) return;
    activeStream.current = "";
    const body = JSON.stringify({ streamId: id, ...count.current });
    if (leaving) { navigator.sendBeacon("/api/livekit/end", new Blob([body], { type: "application/json" })); return; }
    return fetch("/api/livekit/end", { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => {});
  };
  // Closed the tab or tapped away without END
  useEffect(() => {
    const leave = () => { closeStream(true); roomRef.current?.disconnect(); };
    window.addEventListener("pagehide", leave);
    return () => { window.removeEventListener("pagehide", leave); leave(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const goLive = async () => {
    setErr(""); setPhase("starting");
    const r = await fetch("/api/livekit/token", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "start", title, access, priceCents: Math.round(price * 100) }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) ?? { error: "Couldn't reach the server. Try again." };
    if (j.error) { setErr(j.error); setPhase("preview"); return; }
    if (j.demo) { setLiveId("demo-live"); setPhase("live"); return; } // demo keeps local preview running

    count.current = { peak: 0, comments: 0 };
    activeStream.current = j.streamId; setLiveId(j.streamId);
    previewStream.current?.getTracks().forEach((t) => t.stop());
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    const seen = () => { const n = room.remoteParticipants.size; setViewers(n); count.current.peak = Math.max(count.current.peak, n); };
    room.on(RoomEvent.ParticipantConnected, (p) => {
      seen();
      say({ from: p.name || "Someone", fromId: p.identity, text: "", joined: true });
    });
    room.on(RoomEvent.RoomMetadataChanged, (m) => setState(parseRoomState(m)));
    room.on(RoomEvent.ParticipantDisconnected, seen);
    room.on(RoomEvent.DataReceived, (payload, sender) => {
      const e = dec(payload, sender);
      if (e?.t === "like") { setLikes((n) => n + e.n); heart(); }
      if (e?.t === "comment") { say(e); count.current.comments++; }
      if (e?.t === "gift") { gift(e.from, e.gift, e.avatar); addGifter(e.fromId, e.from, e.gift, e.avatar); }
    });
    try {
      await room.connect(j.url, j.token);
      await room.localParticipant.setCameraEnabled(true, { facingMode: facing, resolution: { width: 720, height: 1280 } });
      await room.localParticipant.setMicrophoneEnabled(true);
      const cam = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
      if (cam && videoRef.current) cam.attach(videoRef.current);
      setMeId(room.localParticipant.identity); setState(parseRoomState(room.metadata)); seen();
      setPhase("live");
    } catch (e) {
      room.disconnect();
      await closeStream();
      setErr("Couldn't connect. Check your signal and try again."); setPhase("preview");
    }
  };

  const end = async () => {
    await closeStream();
    roomRef.current?.disconnect();
    previewStream.current?.getTracks().forEach((t) => t.stop());
    setPhase("ended");
  };

  /** Mute, block, moderator. The room tells everyone's screen when the setting changes. */
  const control = async (body: { action: string; on?: boolean; userId?: string }, done: string) => {
    const j = await send(`/api/streams/${liveId}/controls`, body);
    if (j.error) return toast(j.error);
    if (demo) setState((s) => {
      const k = body.action === "moderator" ? "mods" : "muted", rest = s[k].filter((x) => x !== body.userId);
      return { ...s, [k]: body.on ? [...rest, body.userId!] : rest };
    });
    if (body.action === "block") drop(body.userId!);
    toast(done);
  };
  const manage = (body: { action: string; on?: boolean }, done: string) => { control({ ...body, userId: picked!.fromId }, done); setPicked(null); };

  const flip = async () => {
    const next = facing === "user" ? "environment" : "user";
    setFacing(next);
    const cam = roomRef.current?.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack as any;
    if (cam?.restartTrack) await cam.restartTrack({ facingMode: next });
  };

  const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;

  if (!canPublish) {
    return (
      <div className="page" style={{ display: "grid", placeItems: "center", textAlign: "center" }}>
        <div>
          <div style={{ fontSize: 56 }}>🪪</div>
          <h1>Verify to go live</h1>
          <p className="muted">Models need a quick 18+ ID check and content consent before streaming.</p>
          <Link href="/verify" className="cta">Start verification</Link>
        </div>
      </div>
    );
  }

  if (phase === "ended") {
    return (
      <div className="page" style={{ display: "grid", placeItems: "center", textAlign: "center" }}>
        <div>
          <div style={{ fontSize: 56 }}>🎉</div>
          <h1>Great stream!</h1>
          <p className="muted">{mmss} live · ♥ {likes.toLocaleString()} likes · {viewers} viewers</p>
          {earned > 0 && <p style={{ fontSize: 18 }}>You earned <b>{money(earned)}</b> in gifts</p>}
          {recording && <p>This live is being saved to your creator studio.</p>}
          <Link href="/creator" className="cta">See this live&apos;s stats</Link>
          <div><Link href={`/u/${handle}`} className="cta ghost">View my profile</Link></div>
          <div><button className="cta ghost" onClick={() => { setSecs(0); setLikes(0); setViewers(0); setLiveId(""); setState(EMPTY_ROOM); setPhase("preview"); }}>Go live again</button></div>
        </div>
      </div>
    );
  }

  return (
    <div className="studio">
      <video ref={videoRef} autoPlay playsInline muted className={facing === "environment" ? "back" : ""} />
      <div className="live-top">
        {phase === "live"
          ? <><span className="live-pill">● LIVE {mmss}</span><span className="pill">👁 {viewers}</span><span className="pill">♥ {likes.toLocaleString()}</span>
            {earned > 0 && <span className="pill gift-pill"><GiftBox size={16} /> {money(earned)}</span>}
            <TopGifters list={gifters} onOpen={() => { loadGifters(); setRanking(true); }} />
            <GiftGoal state={state} counts={counts} /></>
          : <Link href="/" className="x" style={{ marginLeft: 0 }}>✕</Link>}
        <button className="x" onClick={flip} aria-label="Flip camera">⟲</button>
      </div>
      {layer}
      {phase === "live" && (
        <>
          <LiveChat lines={lines} hostId={meId} meId={meId} mods={state.mods} onPick={setPicked} />
          <div className="live-bar">
            <CommentBox streamId={liveId} onError={toast} onSent={demo ? (text) => say({ from: handle, fromId: meId, text }) : undefined} />
            <button className="round" aria-label="Live settings" onClick={() => setSettings(true)}>⚙️</button>
            <button className="end-pill" onClick={end}>END</button>
          </div>
        </>
      )}
      {ranking && <GiftersSheet list={gifters} onClose={() => setRanking(false)} />}
      {settings && (
        <>
          <div className="sheet-bg clear" onClick={() => setSettings(false)} />
          <div className="sheet" role="dialog" aria-label="Live settings">
            <h3>Live settings</h3>
            <LiveSettingsForm onSaved={(x) => demo && setState((r) => applySettings(r, x))} />
            <button className="cta full" onClick={() => setSettings(false)}>Done</button>
          </div>
        </>
      )}
      {notice && <ScreenshotNotice creator onClose={() => setNotice(false)} />}
      {picked && (
        <>
          <div className="sheet-bg clear" onClick={() => setPicked(null)} />
          <div className="sheet" role="dialog" aria-label={`Manage ${picked.from}`}>
            <h3>@{picked.from}</h3>
            {state.muted.includes(picked.fromId)
              ? <button className="list-btn" onClick={() => manage({ action: "mute", on: false }, `${picked.from} can comment again`)}>Unmute</button>
              : <button className="list-btn" onClick={() => manage({ action: "mute", on: true }, `${picked.from} is muted`)}>Mute for this live</button>}
            {state.mods.includes(picked.fromId)
              ? <button className="list-btn" onClick={() => manage({ action: "moderator", on: false }, `${picked.from} is no longer a moderator`)}>Remove as moderator</button>
              : <button className="list-btn" onClick={() => manage({ action: "moderator", on: true }, `${picked.from} can now mute people in your lives`)}>Make moderator</button>}
            <button className="list-btn" style={{ color: "#ff5c7f" }} onClick={() => manage({ action: "block" }, `${picked.from} is blocked and removed`)}>Block and remove from live</button>
          </div>
        </>
      )}
      {phase !== "live" && <div className="controls">
        {err && <div className="toast" style={{ background: "var(--live)" }}>{err}</div>}
        {phase === "preview" && (
          <>
            <input className="title-in" placeholder="Add a title (optional)" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
            <div className="seg" role="radiogroup" aria-label="Who can watch">
              <button role="radio" aria-checked={access === "free"} className={access === "free" ? "on" : ""} onClick={() => setAccess("free")}>Free</button>
              <button role="radio" aria-checked={access === "paid"} className={access === "paid" ? "on" : ""} onClick={() => setAccess("paid")}>Paid 🔒</button>
            </div>
            <button className="pill" style={{ fontSize: 14, padding: "10px 16px", borderRadius: 99 }} onClick={() => setSettings(true)}>⚙️ Live settings</button>
            {access === "paid" && (
              <div className="price-row">
                {[3, 5, 10, 20].map((p) => <button key={p} className={price === p ? "on" : ""} onClick={() => setPrice(p)}>${p}</button>)}
                <label>$<input type="number" min={1} max={100} value={price} onChange={(e) => setPrice(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} aria-label="Custom price" /></label>
              </div>
            )}
          </>
        )}
        <button className="go-btn" onClick={goLive} disabled={phase === "starting"}>{phase === "starting" ? "…" : "GO LIVE"}</button>
        <span className="muted" style={{ textShadow: "0 1px 3px #000", color: "#ddd" }}>
          {access === "paid" ? `Fans pay $${price} to join. You keep $${(price * 0.8).toFixed(2)} each.` : recording ? "Your live is recorded and saved to your creator studio" : "Fans can watch while you're live. Lives aren't saved yet."}
        </span>
      </div>}
      {demo && <div className="demo-flag">DEMO · camera preview only</div>}
    </div>
  );
}
