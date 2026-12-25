"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { dec } from "@/lib/live-events";
import { useLiveFx } from "./useLiveFx";

type Phase = "preview" | "starting" | "live" | "ended";

/**
 * The one-button studio. Model opens this on their phone, sees the selfie camera,
 * taps GO LIVE. If recording is set up it starts automatically and is kept while it is one of their 3 newest lives.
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
    const b = setInterval(() => { setViewers((v) => v + 1); if (Math.random() > .6) gift("solemate", "heels"); else toast("archlover joined"); }, 3000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [demo, phase, heart, toast, gift]);

  /** Closes the live on the server so it never stays listed with nobody in it. The beacon still sends while the page is closing. */
  const closeStream = (leaving = false) => {
    const id = activeStream.current;
    if (!id) return;
    activeStream.current = "";
    const body = JSON.stringify({ streamId: id });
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
    if (j.demo) { setPhase("live"); return; } // demo keeps local preview running

    activeStream.current = j.streamId;
    previewStream.current?.getTracks().forEach((t) => t.stop());
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    room.on(RoomEvent.ParticipantConnected, () => setViewers(room.remoteParticipants.size));
    room.on(RoomEvent.ParticipantDisconnected, () => setViewers(room.remoteParticipants.size));
    room.on(RoomEvent.DataReceived, (payload) => {
      const e = dec(payload);
      if (e?.t === "like") { setLikes((n) => n + e.n); heart(); }
      if (e?.t === "gift") gift(e.from, e.gift);
    });
    try {
      await room.connect(j.url, j.token);
      await room.localParticipant.setCameraEnabled(true, { facingMode: facing, resolution: { width: 720, height: 1280 } });
      await room.localParticipant.setMicrophoneEnabled(true);
      const cam = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
      if (cam && videoRef.current) cam.attach(videoRef.current);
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
          {recording && <p>Your <b>3 newest lives</b> stay on your profile. Older ones are deleted automatically.</p>}
          <Link href={`/u/${handle}`} className="cta">View my profile</Link>
          <div><button className="cta ghost" onClick={() => { setSecs(0); setLikes(0); setViewers(0); setPhase("preview"); }}>Go live again</button></div>
        </div>
      </div>
    );
  }

  return (
    <div className="studio">
      <video ref={videoRef} autoPlay playsInline muted className={facing === "environment" ? "back" : ""} />
      <div className="live-top">
        {phase === "live"
          ? <><span className="live-pill">● LIVE {mmss}</span><span className="pill">👁 {viewers}</span><span className="pill">♥ {likes.toLocaleString()}</span></>
          : <Link href="/" className="x" style={{ marginLeft: 0 }}>✕</Link>}
        <button className="x" onClick={flip} aria-label="Flip camera">⟲</button>
      </div>
      {layer}
      <div className="controls">
        {err && <div className="toast" style={{ background: "var(--live)" }}>{err}</div>}
        {phase === "preview" && (
          <>
            <input className="title-in" placeholder="Add a title (optional)" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
            <div className="seg" role="radiogroup" aria-label="Who can watch">
              <button role="radio" aria-checked={access === "free"} className={access === "free" ? "on" : ""} onClick={() => setAccess("free")}>Free</button>
              <button role="radio" aria-checked={access === "paid"} className={access === "paid" ? "on" : ""} onClick={() => setAccess("paid")}>Paid 🔒</button>
            </div>
            {access === "paid" && (
              <div className="price-row">
                {[3, 5, 10, 20].map((p) => <button key={p} className={price === p ? "on" : ""} onClick={() => setPrice(p)}>${p}</button>)}
                <label>$<input type="number" min={1} max={100} value={price} onChange={(e) => setPrice(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} aria-label="Custom price" /></label>
              </div>
            )}
          </>
        )}
        {phase === "live"
          ? <button className="go-btn end" onClick={end}>END</button>
          : <button className="go-btn" onClick={goLive} disabled={phase === "starting"}>{phase === "starting" ? "…" : "GO LIVE"}</button>}
        <span className="muted" style={{ textShadow: "0 1px 3px #000", color: "#ddd" }}>
          {phase === "live" ? `${access === "paid" ? `Paid live · $${price} to join · ` : ""}${recording ? "Recording · your 3 newest lives stay on your profile" : "You're live"}`
            : access === "paid" ? `Fans pay $${price} to join. You keep $${(price * 0.8).toFixed(2)} each.` : recording ? "Your live is recorded. Your 3 newest lives stay on your profile" : "Fans can watch while you're live. Lives aren't saved yet."}
        </span>
      </div>
      {demo && <div className="demo-flag">DEMO · camera preview only</div>}
    </div>
  );
}
