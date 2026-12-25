"use client";
import { useState } from "react";
import type { Model, Photo } from "@/lib/types";
import { send } from "./SettingsUI";

/** Creators only: put another creator's post on your page, or shout them out. The server and database check this again. */
export default function ShareSheet({ target, photo, onClose }: { target: Model; photo?: Photo; onClose: () => void }) {
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = photo ? `/p/${photo.id}` : `/u/${target.handle}`;
  const post = async () => {
    setBusy(true); setMsg("");
    const j = await send("/api/share", { photoId: photo?.id, creatorId: target.id, note });
    setBusy(false);
    if (j.error) return setMsg(j.error);
    setDone(true);
  };
  const copy = () => navigator.clipboard.writeText(location.origin + path).then(() => setMsg("Link copied."), () => setMsg("Couldn't copy the link."));
  return (
    <>
      <div className="sheet-bg" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={photo ? "Share this post" : "Shout out this creator"} onClick={(e) => e.stopPropagation()}>
        {done ? (
          <><h3>{photo ? "Shared" : "Shout-out posted"}</h3>
            <p className="muted" style={{ textAlign: "center" }}>It's on your page and in Explore, with a link to @{target.handle}.</p>
            <button className="cta full" onClick={onClose}>Done</button></>
        ) : (
          <><h3>{photo ? `Share @${target.handle}'s post` : `Shout out @${target.handle}`}</h3>
            <textarea rows={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Your note"
              placeholder={photo ? "Say something about it (optional)" : "Tell your fans why they should follow them"} />
            <button className="cta full" onClick={post} disabled={busy || (!photo && !note.trim())}>{busy ? "Posting…" : photo ? "Share to my page" : "Post shout-out"}</button>
            <button className="cta ghost full" onClick={copy}>Copy link</button>
            {msg && <p className="muted" role="status" style={{ textAlign: "center" }}>{msg}</p>}</>
        )}
      </div>
    </>
  );
}
