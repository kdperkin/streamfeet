"use client";
import { useState } from "react";
import { send } from "./SettingsUI";

/** Saves a follow or unfollow. Signed-out people go to log in first. Returns an error to show, if any. */
export async function saveFollow(creatorId: string, follow: boolean): Promise<string | undefined> {
  const j = await send("/api/follow", { creatorId, follow });
  if (j.error === "Sign in first") { location.href = `/login?next=${encodeURIComponent(location.pathname)}`; return; }
  return j.error;
}

/** Follow / Following. Changes right away and flips back if saving fails. */
export default function FollowButton({ creatorId, following, onChange, small }:
  { creatorId: string; following: boolean; onChange?: (on: boolean) => void; small?: boolean }) {
  const [on, setOn] = useState(following);
  const [busy, setBusy] = useState(false);
  const set = (v: boolean) => { setOn(v); onChange?.(v); };
  const tap = async (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (busy) return;
    setBusy(true); set(!on);
    if (await saveFollow(creatorId, !on)) set(on);
    setBusy(false);
  };
  return <button className={small ? `follow-sm${on ? " on" : ""}` : `cta${on ? " ghost" : ""}`} aria-pressed={on} onClick={tap}>{on ? "Following" : small ? "Follow" : "+ Follow"}</button>;
}
