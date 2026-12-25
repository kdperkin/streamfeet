"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import type { Model, Stream } from "@/lib/types";
import { money, type Gift } from "@/lib/types";
import { dec, EMPTY_ROOM, enc, parseRoomState, type RoomState } from "@/lib/live-events";
import { BIG_GIFT_CENTS } from "@/lib/types";
import { artBg, Avatar } from "./Art";
import GiftIcon, { GiftBox } from "./GiftIcon";
import FollowButton from "./FollowButton";
import GiftGoal from "./GiftGoal";
import GiftSheet from "./GiftSheet";
import { CommentBox, LiveChat, useLiveChat, type ChatLine } from "./LiveChat";
import ReportSheet from "./ReportSheet";
import ScreenGuard, { ScreenshotNotice } from "./ScreenGuard";
import { send } from "./SettingsUI";
import { GiftersSheet, TopGifters, useTopGifters } from "./TopGifters";
import { useLiveFx } from "./useLiveFx";
import { usePayMethods } from "@/lib/usePayMethods";
import { signInToBuy } from "@/lib/signin";

const COMBO_MS = 5000;

/** Viewer screen: watch, tap anywhere to like, comment, send gifts. */
export default function LiveRoom({ stream, model, demo, hasAccess = true, following = null }: { stream: Stream; model: Model; demo: boolean; hasAccess?: boolean; following?: boolean | null }) {
  const [unlocked, setUnlocked] = useState(hasAccess);
  const pay = usePayMethods();
  const [payErr, setPayErr] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const roomRef = useRef<Room | null>(null);
  const pendingTaps = useRef(0);
  const [likes, setLikes] = useState(stream.likes);
  const [viewers, setViewers] = useState(stream.viewers ?? 0);
  const [canFollow, setCanFollow] = useState(following === false); // hides once followed; unfollow from the profile
  const [ended, setEnded] = useState(false);
  const [gifts, setGifts] = useState(false);
  const [report, setReport] = useState(false);
  const [balance, setBalance] = useState(demo ? 100000 : 0);
  useEffect(() => { if (!demo) fetch("/api/wallet").then((r) => r.json()).then((w) => { wallet.current = w.balanceCents ?? 0; setBalance(wallet.current); }).catch(() => {}); }, [demo]);
  const wallet = useRef(balance);          // same number, readable between fast taps
  const sending = useRef<Promise<unknown>>(Promise.resolve());
  const batch = useRef(0);
  const [err, setErr] = useState("");
  const [meId, setMeId] = useState("");
  const [state, setState] = useState<RoomState>(EMPTY_ROOM);
  const [myHandle, setMyHandle] = useState(demo ? "demo_fan" : ""); // on the video as a watermark
  const [notice, setNotice] = useState(true);
  const [reporting, setReporting] = useState(false);
  const [picked, setPicked] = useState<ChatLine | null>(null); // whose comment was tapped
  const [ranking, setRanking] = useState(false);
  const [combo, setCombo] = useState<{ gift: Gift; n: number } | null>(null);
  const comboTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { lines, say } = useLiveChat();
  const { list: gifters, counts, load: loadGifters, add: addGifter } = useTopGifters(unlocked ? stream.id : "");
  const { heart, toast, gift, layer } = useLiveFx();

  useEffect(() => {
    if (!unlocked) return;
    if (demo) {
      // Simulated crowd so the demo feels alive
      const names = ["toefan22", "archlover", "polishpls", "solemate", "heelhunter"];
      const a = setInterval(() => { heart(); setLikes((n) => n + 1); }, 450);
      const b = setInterval(() => {
        const n = names[Math.floor(Math.random() * names.length)];
        const roll = Math.random();
        if (roll > .6) gift(n, "rose");
        else if (roll > .25) say({ from: n, fromId: n, text: ["love the color 😍", "hi from Miami", "best live today", "show the anklet!"][Math.floor(Math.random() * 4)] });
        else say({ from: n, fromId: n, text: "", joined: true });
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
      room.on(RoomEvent.ParticipantConnected, (p) => {
        setViewers(room.remoteParticipants.size);
        say({ from: p.name || "Someone", fromId: p.identity, text: "", joined: true });
      });
      room.on(RoomEvent.RoomMetadataChanged, (m) => setState(parseRoomState(m)));
      room.on(RoomEvent.ParticipantDisconnected, (p) => {
        setViewers(room.remoteParticipants.size);
        if (p.identity === model.id) setEnded(true);
      });
      room.on(RoomEvent.Disconnected, () => setEnded(true));
      room.on(RoomEvent.DataReceived, (payload, sender) => {
        const e = dec(payload, sender);
        if (e?.t === "like") { setLikes((n) => n + e.n); for (let i = 0; i < Math.min(e.n, 5); i++) heart(); }
        if (e?.t === "comment") say(e);
        // My own gifts are already on screen from when I sent them
        if (e?.t === "gift" && e.fromId !== room.localParticipant.identity) { gift(e.from, e.gift, e.avatar); addGifter(e.fromId, e.from, e.gift, e.avatar); }
      });
      if (cancelled) return;
      try {
        await room.connect(j.url, j.token);
      } catch { setErr("Couldn't connect. Check your signal and try again."); return; }
      setViewers(room.remoteParticipants.size);
      setMeId(room.localParticipant.identity); setMyHandle(room.localParticipant.name ?? "");
      setState(parseRoomState(room.metadata));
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
  }, [demo, stream.id, model.id, heart, gift, say, addGifter, unlocked]);

  const buyTicket = async (method: "wallet" | "card" | "paypal") => {
    setPayErr("");
    const r = await fetch("/api/tickets", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ streamId: stream.id, method }) });
    if (r.status === 401) return signInToBuy();
    const j = await r.json();
    if (j.url) { location.href = j.url; return; }
    if (j.error) return setPayErr(j.error);
    if (method === "wallet") { wallet.current -= stream.priceCents ?? 0; setBalance(wallet.current); }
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
  /** Gifts are sent one after another, so fast combo taps can't overtake each other. A failed one cancels the taps behind it. */
  const sendGift = (g: Gift) => {
    setGifts(false);
    if (wallet.current < g.priceCents) { setCombo(null); setGifts(true); return; }
    wallet.current -= g.priceCents; setBalance(wallet.current);
    clearTimeout(comboTimer.current);
    if (g.priceCents < BIG_GIFT_CENTS) {
      setCombo((c) => ({ gift: g, n: c?.gift.id === g.id ? c.n + 1 : 1 }));
      comboTimer.current = setTimeout(() => setCombo(null), COMBO_MS);
    } else setCombo(null);
    const refund = () => { wallet.current += g.priceCents; setBalance(wallet.current); };
    const run = batch.current;
    sending.current = sending.current.then(async () => {
      if (run !== batch.current) return refund();
      const r = await fetch("/api/gifts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ streamId: stream.id, giftId: g.id }) }).catch(() => null);
      if (r?.status === 401) return signInToBuy();
      const j = (await r?.json().catch(() => null)) ?? { error: "No connection. Check your wallet before you try again." };
      if (!j.ok) { batch.current++; refund(); setCombo(null); return toast(j.error ?? "Gift failed"); }
      gift("You", g.id);
      addGifter(meId || "me", "You", g.id);
    });
  };
  const mod = state.mods.includes(meId);
  const canMute = mod && picked && picked.fromId !== model.id && !state.mods.includes(picked.fromId);
  const mute = async (on: boolean) => {
    const p = picked!; setPicked(null);
    const j = await send(`/api/streams/${stream.id}/controls`, { action: "mute", on, userId: p.fromId });
    toast(j.error ?? (on ? `${p.from} is muted` : `${p.from} can comment again`));
  };
  const closed = mod ? undefined : state.commentsOff ? "Comments are off" : meId && state.muted.includes(meId) ? "You are muted" : state.followersOnly && canFollow ? "Follow to comment" : undefined;

  return (
    <div className="slide no-copy" style={{ height: "calc(100dvh - var(--nav-h))" }} onClick={tap} onContextMenu={(e) => e.preventDefault()}>
      <div className="art" style={{ background: artBg(stream.hue) }}>
        {demo ? <span>💅</span> : <video ref={videoRef} autoPlay playsInline disablePictureInPicture />}
      </div>
      <div className="shade" />
      <ScreenGuard handle={myHandle} />
      <div className="live-top" onClick={(e) => e.stopPropagation()}>
        <Link href={`/u/${model.handle}`} className="who">
          <Avatar name={model.displayName} hue={model.avatarHue} url={model.avatarUrl} live />
          <div><div style={{ fontWeight: 700, fontSize: 13 }}>{model.displayName}</div>
            <div style={{ fontSize: 11 }}>♥ {likes.toLocaleString()}</div></div>
        </Link>
        {canFollow && <FollowButton creatorId={model.id} following={false} small onChange={(on) => setCanFollow(!on)} />}
        <span className="live-pill">● LIVE</span><span className="pill">👁 {Math.max(viewers, 0)}</span>
        <TopGifters list={gifters} onOpen={() => { loadGifters(); setRanking(true); }} />
        <GiftGoal state={state} counts={counts} />
        <button className="x" onClick={() => setReport(true)} aria-label="Report">⋯</button>
        <Link href="/" className="x" style={{ marginLeft: 4 }} aria-label="Close">✕</Link>
      </div>
      {layer}
      <LiveChat lines={lines} hostId={model.id} meId={meId} mods={state.mods} onPick={setPicked} />
      {(ended || err) && (
        <div className="sheet-bg" style={{ display: "grid", placeItems: "center", textAlign: "center" }}>
          <div><h2>{err || "Live has ended"}</h2>
            <Link className="cta" href={`/u/${model.handle}`}>Watch replay on profile</Link></div>
        </div>
      )}
      <div className="live-bar" onClick={(e) => e.stopPropagation()}>
        <CommentBox streamId={stream.id} closed={closed} onError={toast} onSent={demo ? (text) => say({ from: "You", fromId: meId, text }) : undefined} />
        {!state.giftsOff && <button className="round" onClick={() => setGifts(true)} aria-label="Send gift"><GiftBox /></button>}
      </div>
      {combo && !gifts && !state.giftsOff && (
        <button className="combo" onClick={(e) => { e.stopPropagation(); sendGift(combo.gift); }} aria-label={`Send another ${combo.gift.name}, ${money(combo.gift.priceCents)}`}>
          <svg key={combo.n} viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="39" pathLength={100} /></svg>
          <GiftIcon gift={combo.gift} size={38} /><b>x{combo.n}</b><small>Send again {money(combo.gift.priceCents)}</small>
        </button>
      )}
      {ranking && <div onClick={(e) => e.stopPropagation()}><GiftersSheet list={gifters} onClose={() => setRanking(false)} /></div>}
      {picked && canMute && !reporting && (
        <div onClick={(e) => e.stopPropagation()}>
          <div className="sheet-bg clear" onClick={() => setPicked(null)} />
          <div className="sheet" role="dialog" aria-label={`Manage ${picked.from}`}>
            <h3>@{picked.from}</h3>
            {state.muted.includes(picked.fromId)
              ? <button className="list-btn" onClick={() => mute(false)}>Unmute</button>
              : <button className="list-btn" onClick={() => mute(true)}>Mute for this live</button>}
            <button className="list-btn" onClick={() => setReporting(true)}>Report</button>
          </div>
        </div>
      )}
      {picked && (!canMute || reporting) && <div onClick={(e) => e.stopPropagation()}><ReportSheet targetType="profile" targetId={picked.fromId} userId={picked.fromId} onClose={() => { setPicked(null); setReporting(false); }} /></div>}
      {notice && !ended && !err && <ScreenshotNotice onClose={() => setNotice(false)} />}
      {gifts && !state.giftsOff && <div onClick={(e) => e.stopPropagation()}><GiftSheet balanceCents={balance} onSend={sendGift} onClose={() => setGifts(false)} /></div>}
      {report && <div onClick={(e) => e.stopPropagation()}><ReportSheet targetType="stream" targetId={stream.id} userId={model.id} onClose={() => setReport(false)} /></div>}
      {demo && <div className="demo-flag">DEMO · balance {money(balance)}</div>}
    </div>
  );
}
