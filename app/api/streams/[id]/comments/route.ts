import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo, liveEnabled } from "@/lib/config";
import { COMMENT_MAX } from "@/lib/live-events";
import { hasBlockedWord } from "@/lib/live-settings";
import { getRoomState, sendToRoom } from "@/lib/livekit";
import { moderateText } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

const no = (error: string, status: number) => NextResponse.json({ error }, { status });

/** POST { text } — says something in a live. Comments aren't saved; they go to whoever is in the room. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await req.json().catch(() => ({}));
  const text = String(b.text ?? "").replace(/\s+/g, " ").trim().slice(0, COMMENT_MAX);
  if (!text) return no("Write something first", 400);
  if (!moderateText(text).allowed) return no("That comment isn't allowed", 400);
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  if (!liveEnabled) return no("Live streaming isn't switched on yet", 503);
  const me = await getMe();
  if (!me) return no("Sign in first", 401);
  const db = supabaseAdmin();
  const [{ data: s }, { data: p }] = await Promise.all([
    db.from("streams").select("room_name, model_id, status").eq("id", id).maybeSingle(),
    db.from("profiles").select("is_banned").eq("id", me.id).single(),
  ]);
  if (!s || s.status !== "live") return no("This live has ended", 404);
  if (!p || p.is_banned) return no("You can't comment", 403);
  try {
    if (s.model_id !== me.id) {
      const [{ data: blocked }, { data: allowed }, state] = await Promise.all([
        db.from("blocks").select("blocker_id").eq("blocker_id", s.model_id).eq("blocked_id", me.id).maybeSingle(),
        db.rpc("has_stream_access", { p_stream: id, p_user: me.id }),
        getRoomState(s.room_name),
      ]);
      if (blocked || !allowed) return no("You can't comment on this live", 403);
      const mod = state.mods.includes(me.id);
      if (state.commentsOff && !mod) return no("Comments are off", 403);
      if (state.followersOnly && !mod) {
        const { data: f } = await db.from("follows").select("creator_id").eq("follower_id", me.id).eq("creator_id", s.model_id).maybeSingle();
        if (!f) return no("Only followers can comment. Tap Follow first.", 403);
      }
      const { data: set } = await db.from("live_settings").select("blocked_words").eq("user_id", s.model_id).maybeSingle();
      if (hasBlockedWord(text, set?.blocked_words ?? [])) return no("The creator doesn't allow a word in that comment", 400);
      if (state.muted.includes(me.id)) return no("The creator muted you for this live", 403);
    }
    await sendToRoom(s.room_name, { t: "comment", id: randomUUID(), text, from: me.handle, fromId: me.id });
  } catch (e) {
    console.error("comment failed", e);
    return no("Couldn't send. Try again.", 502);
  }
  return NextResponse.json({ ok: true });
}
