"use client";
import Link from "next/link";
import { useState } from "react";
import type { TaggedIn } from "@/lib/data";
import { artBg } from "./Art";
import { send } from "./SettingsUI";

export default function TaggedCard({ item: { photo, by } }: { item: TaggedIn }) {
  const [msg, setMsg] = useState("");
  const [off, setOff] = useState(false);
  const untag = async () => {
    const j = await send("/api/mentions", { photoId: photo.id }, "DELETE");
    if (j.error) setMsg(j.error); else setOff(true);
  };
  return (
    <div className="conv">
      <Link href={`/p/${photo.id}`} className="hit">
        <span className="thumb" style={{ background: photo.previewUrl ? `center/cover url(${photo.previewUrl})` : artBg(photo.hue) }} />
        <span style={{ flex: 1, minWidth: 0 }}><b className="conv-last" style={{ display: "block" }}>@{by.handle}</b>
          <span className="muted conv-last" style={{ display: "block" }}>{msg || photo.caption}</span></span>
      </Link>
      {off ? <span className="muted">Tag removed</span> : <button className="link" onClick={untag}>Remove tag</button>}
    </div>
  );
}
