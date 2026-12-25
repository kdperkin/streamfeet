"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import type { Model, Stream } from "@/lib/types";
import { money, type Gift } from "@/lib/types";
import { dec, enc } from "@/lib/live-events";
import { artBg, Avatar } from "./Art";
import { GiftBox } from "./GiftIcon";
import GiftSheet from "./GiftSheet";
import ReportSheet from "./ReportSheet";
import { useLiveFx } from "./useLiveFx";
import { usePayMethods } from "@/lib/usePayMethods";
import { signInToBuy } from "@/lib/signin";

/** Viewer screen: watch, tap anywhere to like, send gifts. */
export default function LiveRoom({ stream, model, demo, hasAccess = true }: { stream: Stream; model: Model; demo: boolean; hasAccess?: boolean }) {
  const [unlocked, setUnlocked] = useState(hasAccess);
  const pay = usePayMethods();
  const [payErr, setPayErr] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const roomRef = useRef<Room | null>(null);
  const pendingTaps = useRef(0);
  const [likes, setLikes] = useState(stream.likes);
  const [viewers, setViewers] = useState(stream.viewers ?? 0);
  const [ended, setEnded] = useState(false);
  const [gifts, setGifts] = useState(false);
  const [report, setReport] = useState(false);
  const [balance, setBalance] = useState(demo ? 100000 : 0);
  useEffect(() => { if (!demo) fetch("/api/wallet").then((r) => r.json()).then((w) => setBalance(w.balanceCents ?? 0)); }, [demo]);
  const [err, setErr] = useState("");
  const { heart, toast, gift, layer } = useLiveFx();

  useEffect(() => {
    if (!unlocked) return;
    if (demo) {
      // Simulated crowd so the demo feels alive
      const names = ["toefan22", "archlover", "polishpls", "solemate", "heelhunter"];
      const a = setInterval(() => { heart(); setLikes((n) => n + 1); }, 450);
      const b = setInterval(() => {
        const n = names[Math.floor(Math.random() * names.length)];
        if (Math.random() > .5) gift(n, "rose"); else toast(`${n} joined`);
        setViewers((v) => v + (Math.random() > .3 ? 1 : -1));
      }, 2600);
      return () => { clearInterval(a); clearInterval(b); };
    }
    let cancelled = false;
    (async () => {
      const r = await fetch("/api/livekit/token", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "watch", streamId: stream.id }) });
      const j = await r.json();
      if (j.needsTicket) { setUnlocked(false); return; }
      if (!j.token) { setErr(j.error ?? "Can't join"); return; }
      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Video && videoRef.current) track.attach(videoRef.current);
        if (track.kind === Track.Kind.Audio) document.body.appendChild(track.attach());
      });
      room.on(RoomEvent.ParticipantConnected, () => setViewers(room.remoteParticipants.size));
      room.on(RoomEvent.ParticipantDisconnected, (p) => {
        setViewers(room.remoteParticipants.size);
        if (p.identity === model.id) setEnded(true);
      });
      room.on(RoomEvent.Disconnected, () => setEnded(true));
      room.on(RoomEvent.DataReceived, (payload) => {
        const e = dec(payload);
        if (e?.t === "like") { setLikes((n) => n + e.n); for (let i = 0; i < Math.min(e.n, 5); i++) heart(); }
        if (e?.t === "gift") gift(e.from, e.gift);
      });
      if (cancelled) return;
      try {
        await room.connect(j.url, j.token);
      } catch { setErr("Couldn't connect. Check your signal and try again."); return; }
      setViewers(room.remoteParticipants.size);
      // The creator may already be publishing when we join
      room.remoteParticipants.forEach((p) => p.trackPublications.forEach((pub) => {
        if (pub.track?.kind === Track.Kind.Video && videoRef.current) pub.track.attach(videoRef.current);
      }));
    })();
    // Persist taps in batches so we don't hit the API on every tap
    const flush = setInterval(() => {
      if (!pendingTaps.current) return;
      const n = pendingTaps.current; pendingTaps.current = 0;
      fetch("/api/like", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "stream", id: stream.id, taps: n }) });
    }, 3000);
    return () => { cancelled = true; clearInterval(flush); roomRef.current?.disconnect(); };
  }, [demo, stream.id, model.id, heart, toast, gift, unlocked]);

  const buyTicket = async (method: "wallet" | "card" | "paypal") => {
    setPayErr("");
    const r = await fetch("/api/tickets", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ streamId: stream.id, method }) });
    if (r.status === 401) return signInToBuy();
    const j = await r.json();
    if (j.url) { location.href = j.url; return; }
    if (j.error) return setPayErr(j.error);
    if (method === "wallet") setBalance((b) => b - (stream.priceCents ?? 0));
    setUnlocked(true);
  };

  if (!unlocked) {
    const price = stream.priceCents ?? 0;
    return (
      <div className="slide" style={{ height: "calc(100dvh - var(--nav-h))" }}>
        <div className="art locked" style={{ background: artBg(stream.hue) }}><span>💅</span></div>
        <div className="sheet-bg" style={{ display: "grid", placeItems: "center", padding: 24 }}>
          <div className="card" style={{ textAlign: "center", width: "100%" }}>
            <div style={{ display: "flex", justifyContent: "center" }}><Avatar name={model.displayName} hue={model.avatarHue} url={model.avatarUrl} live /></div>
            <h2 style={{ marginTop: 10 }}>@{model.handle} is live</h2>
            <p style={{ margin: "4px 0" }}>{stream.title}</p>
            <span className="live-pill">● LIVE · 🔒 Paid</span>
            <p className="muted">Pay once to join. Includes the replay while it is on the creator's profile.</p>
            <button className="cta full" onClick={() => buyTicket("wallet")} disabled={balance < price}>
              Join for {money(price)} from wallet
            </button>
            <p className="muted">Wallet balance {money(balance)}{balance < price ? " · not enough" : ""}</p>
            <button className="cta ghost full" onClick={() => buyTicket("card")}>Pay {money(price)} by card</button>
            {pay.paypal && <button className="cta ghost full" style={{ marginTop: 8 }} onClick={() => buyTicket("paypal")}>Pay {money(price)} with PayPal</button>}
            {payErr && <p style={{ color: "var(--live)" }}>{payErr}</p>}
            <Link href="/" className="muted" style={{ display: "block", marginTop: 10 }}>Not now</Link>
          </div>
        </div>
      </div>
    );
  }

  const tap = () => {
    heart(); setLikes((n) => n + 1); pendingTaps.current++;
    roomRef.current?.localParticipant.publishData(enc({ t: "like", n: 1, from: "" }), { reliable: false });
  };
  const sendGift = async (g: Gift) => {
    setGifts(false);
    const r = await fetch("/api/gifts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ streamId: stream.id, giftId: g.id }) });
    if (r.status === 401) return signInToBuy();
    const j = await r.json();
    if (!j.ok) return toast(j.error ?? "Gift failed");
    setBalance((b) => b - g.priceCents);
    gift("You", g.id);
    roomRef.current?.localParticipant.publishData(enc({ t: "gift", gift: g.id, from: "someone" }), { reliable: true });
  };

  return (
    <div className="slide" style={{ height: "calc(100dvh - var(--nav-h))" }} onClick={tap}>
      <div className="art" style={{ background: artBg(stream.hue) }}>
        {demo ? <span>💅</span> : <video ref={videoRef} autoPlay playsInline />}
      </div>
      <div className="shade" />
      <div className="live-top" onClick={(e) => e.stopPropagation()}>
        <Link href={`/u/${model.handle}`} className="who">
          <Avatar name={model.displayName} hue={model.avatarHue} url={model.avatarUrl} live />
          <div><div style={{ fontWeight: 700, fontSize: 13 }}>{model.displayName}</div>
            <div style={{ fontSize: 11 }}>♥ {likes.toLocaleString()}</div></div>
        </Link>
        <span className="live-pill">● LIVE</span><span className="pill">👁 {Math.max(viewers, 0)}</span>
        <button className="x" onClick={() => setReport(true)} aria-label="Report">⋯</button>
        <Link href="/" className="x" style={{ marginLeft: 4 }} aria-label="Close">✕</Link>
      </div>
      {layer}
      {(ended || err) && (
        <div className="sheet-bg" style={{ display: "grid", placeItems: "center", textAlign: "center" }}>
          <div><h2>{err || "Live has ended"}</h2>
            <Link className="cta" href={`/u/${model.handle}`}>Watch replay on profile</Link></div>
        </div>
      )}
      <div className="live-bar" onClick={(e) => e.stopPropagation()}>
        <div className="hint" onClick={tap}>Tap anywhere to like ♥</div>
        <button className="round" onClick={() => setGifts(true)} aria-label="Send gift"><GiftBox /></button>
      </div>
      {gifts && <div onClick={(e) => e.stopPropagation()}><GiftSheet balanceCents={balance} onSend={sendGift} onClose={() => setGifts(false)} /></div>}
      {report && <div onClick={(e) => e.stopPropagation()}><ReportSheet targetType="stream" targetId={stream.id} userId={model.id} onClose={() => setReport(false)} /></div>}
      {demo && <div className="demo-flag">DEMO · balance {money(balance)}</div>}
    </div>
  );
}
