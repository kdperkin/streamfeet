import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo, liveEnabled } from "@/lib/config";
import { getRoomState, removeFromRoom, setRoomState } from "@/lib/livekit";
import { supabaseAdmin } from "@/lib/supabase/server";

const no = (error: string, status: number) => NextResponse.json({ error }, { status });
const MAX_MODS = 20;

/**
 * Managing people during a live. POST { action, userId, on }
 * "mute" (this live only): the creator or a moderator. "block" and "moderator" (all their lives): the creator only.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { action, on, userId } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  if (!liveEnabled) return no("Live streaming isn't switched on yet", 503);
  const me = await getMe();
  if (!me) return no("Sign in first", 401);
  const db = supabaseAdmin();
  const { data: s } = await db.from("streams").select("room_name, model_id, status").eq("id", id).maybeSingle();
  if (!s || s.status !== "live") return no("This live has ended", 404);
  if (typeof userId !== "string" || !userId || userId.length > 64 || userId === me.id) return no("Unknown person", 400);
  const creator = s.model_id === me.id;
  try {
    const state = await getRoomState(s.room_name);
    if (!creator && !(action === "mute" && state.mods.includes(me.id))) return no("Only the creator can do that", 403);
    if (!creator && (userId === s.model_id || state.mods.includes(userId))) return no("You can't mute the creator or another moderator", 403);
    const without = (l: string[]) => l.filter((x) => x !== userId);
    if (action === "block") {
      const { error } = await db.from("blocks").upsert({ blocker_id: me.id, blocked_id: userId }, { ignoreDuplicates: true });
      if (error) throw new Error(error.message);
      if (state.mods.includes(userId)) await setRoomState(s.room_name, { ...state, mods: without(state.mods) });
      await removeFromRoom(s.room_name, userId);
    } else if (action === "mute") {
      await setRoomState(s.room_name, { ...state, muted: [...without(state.muted), ...(on ? [userId] : [])].slice(-500) });
    } else if (action === "moderator") {
      if (on && state.mods.length >= MAX_MODS) return no(`You can have up to ${MAX_MODS} moderators`, 400);
      const { error } = on ? await db.from("live_moderators").upsert({ creator_id: me.id, moderator_id: userId }, { ignoreDuplicates: true })
        : await db.from("live_moderators").delete().match({ creator_id: me.id, moderator_id: userId });
      if (error) throw new Error(error.message);
      await setRoomState(s.room_name, { ...state, mods: [...without(state.mods), ...(on ? [userId] : [])], muted: on ? without(state.muted) : state.muted });
    } else return no("Unknown action", 400);
  } catch (e) {
    console.error("live control failed", action, e);
    return no("Couldn't save. Try again.", 502);
  }
  return NextResponse.json({ ok: true });
}
