import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo, liveEnabled } from "@/lib/config";
import { getRoomState, removeFromRoom, setRoomState } from "@/lib/livekit";
import { supabaseAdmin } from "@/lib/supabase/server";

const no = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * The creator's controls during their own live.
 * POST { action: "comments", on } | { action: "mute", userId, on } | { action: "block", userId }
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
  if (!s || s.model_id !== me.id) return no("Not your live", 403);
  if (s.status !== "live") return no("This live has ended", 404);
  if (action !== "comments" && (typeof userId !== "string" || !userId || userId.length > 64 || userId === me.id)) return no("Unknown person", 400);
  try {
    if (action === "block") {
      const { error } = await db.from("blocks").upsert({ blocker_id: me.id, blocked_id: userId }, { ignoreDuplicates: true });
      if (error) throw new Error(error.message);
      await removeFromRoom(s.room_name, userId);
    } else if (action === "comments" || action === "mute") {
      const state = await getRoomState(s.room_name);
      if (action === "comments") state.commentsOff = !on;
      else state.muted = [...state.muted.filter((x) => x !== userId), ...(on ? [userId] : [])].slice(-500);
      await setRoomState(s.room_name, state);
    } else return no("Unknown action", 400);
  } catch (e) {
    console.error("live control failed", action, e);
    return no("Couldn't save. Try again.", 502);
  }
  return NextResponse.json({ ok: true });
}
