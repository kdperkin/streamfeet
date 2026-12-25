"use client";
import Link from "next/link";
import { useState } from "react";
import type { Share } from "@/lib/types";
import { artBg, Avatar } from "./Art";
import Caption from "./Caption";
import ReportSheet from "./ReportSheet";
import { send } from "./SettingsUI";

/** One share or shout-out. Everyone can see it; the two creators in it can take it down, others can report it. */
export default function ShareCard({ share: s, meId, demo }: { share: Share; meId?: string; demo?: boolean }) {
  const [gone, setGone] = useState(false);
  const [report, setReport] = useState(false);
  const [err, setErr] = useState("");
  const mine = !!meId && (meId === s.by.id || meId === s.target.id);
  const remove = async () => {
    const j = await send("/api/share", { id: s.id }, "DELETE");
    if (j.error) setErr(j.error); else setGone(true);
  };
  if (gone) return null;
  return (
    <div className="card share-card">
      <div className="row">
        <Link href={`/u/${s.by.handle}`} className="hit"><Avatar name={s.by.displayName} hue={s.by.avatarHue} url={s.by.avatarUrl} size={34} />
          <span className="conv-last"><b>@{s.by.handle}</b> <span className="muted">{s.photo ? "shared a post" : "gave a shout-out"}</span></span></Link>
        {mine ? <button className="link" onClick={remove}>Remove</button>
          : meId && !demo ? <button onClick={() => setReport(true)} aria-label="Report or block">⋯</button> : null}
      </div>
      {s.note && <p><Caption text={s.note} mentions={[s.target.handle]} /></p>}
      <Link href={s.photo ? `/p/${s.photo.id}` : `/u/${s.target.handle}`} className="hit share-target">
        {s.photo
          ? <span className="thumb" style={{ background: s.photo.previewUrl ? `center/cover url(${s.photo.previewUrl})` : artBg(s.photo.hue) }} />
          : <Avatar name={s.target.displayName} hue={s.target.avatarHue} url={s.target.avatarUrl} size={48} />}
        <span style={{ flex: 1, minWidth: 0 }}><b className="conv-last" style={{ display: "block" }}>{s.target.displayName}</b>
          <span className="muted conv-last" style={{ display: "block" }}>@{s.target.handle}{s.photo?.caption ? ` · ${s.photo.caption}` : ""}</span></span>
        <span className="muted" aria-hidden="true">›</span>
      </Link>
      {err && <p className="muted" role="alert">{err}</p>}
      {report && <ReportSheet targetType="share" targetId={s.id} userId={s.by.id} onClose={() => setReport(false)} />}
    </div>
  );
}
