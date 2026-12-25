"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { COMMENT_MAX } from "@/lib/live-events";
import { send } from "./SettingsUI";

export type ChatLine = { id: string; from: string; fromId: string; text: string; joined?: boolean };

/** Keeps the newest 60 lines of a live's chat. */
export function useLiveChat() {
  const [lines, setLines] = useState<ChatLine[]>([]);
  const say = useCallback((l: Omit<ChatLine, "id"> & { id?: string }) =>
    setLines((x) => [...x.slice(-59), { ...l, id: l.id ?? String(Math.random()) }]), []);
  const drop = useCallback((fromId: string) => setLines((x) => x.filter((l) => l.fromId !== fromId)), []);
  return { lines, say, drop };
}

/** Comments over the video, newest at the bottom. Tap someone's comment to report them, or manage them as the creator. */
export function LiveChat({ lines, hostId, meId, mods = [], onPick }: { lines: ChatLine[]; hostId: string; meId: string; mods?: string[]; onPick: (l: ChatLine) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true); // don't yank someone back down while they read older comments
  useEffect(() => { if (atEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines]);
  return (
    <div className="live-chat" ref={box} role="log" aria-label="Live comments"
      onScroll={(e) => { const b = e.currentTarget; atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 30; }}>
      {lines.map((l) => {
        const body = <><b>{l.from}</b>{l.fromId === hostId && <em>Creator</em>}{mods.includes(l.fromId) && <em>Mod</em>} {l.joined ? "joined" : l.text}</>;
        return l.joined || l.fromId === meId || l.fromId === hostId
          ? <p key={l.id} className={l.joined ? "joined" : undefined}>{body}</p>
          : <button key={l.id} onClick={(e) => { e.stopPropagation(); onPick(l); }}>{body}</button>;
      })}
    </div>
  );
}

/** The "Add comment" box. `closed` is the reason nobody (or this person) can comment. */
export function CommentBox({ streamId, closed, onError, onSent }:
  { streamId: string; closed?: string; onError: (m: string) => void; onSent?: (text: string) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const post = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const j = await send(`/api/streams/${streamId}/comments`, { text: t });
    setBusy(false);
    if (j.error) return onError(j.error); // keeps the text so it can be tried again
    setText(""); onSent?.(t);
  };
  return (
    <form className="comment-box" onSubmit={(e) => { e.preventDefault(); post(); }}>
      <input value={text} maxLength={COMMENT_MAX} disabled={!!closed} placeholder={closed || "Add comment..."} aria-label="Add comment"
        autoComplete="off" enterKeyHint="send" onChange={(e) => setText(e.target.value)} />
      {text.trim() && !closed && <button disabled={busy} aria-label="Send comment">Send</button>}
    </form>
  );
}
