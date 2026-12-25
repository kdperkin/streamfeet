import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { config, isDemo, liveEnabled } from "@/lib/config";
import { endRoom } from "@/lib/livekit";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Model taps "End". Stream moves to processing; the replay stays while it fits in the creator's saved hours. */
export async function POST(req: Request) {
  const { streamId, peak, comments } = await req.json().catch(() => ({}));
  if (isDemo || !liveEnabled) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  const db = supabaseAdmin();
  const { data: s } = await db.from("streams").select("*").eq("id", streamId).single();
  if (!s || !me || s.model_id !== me.id) return NextResponse.json({ error: "Not your stream" }, { status: 403 });
  const ended = new Date();
  const expires = new Date(ended.getTime() + config.replayTtlDays * 86400_000);
  // No recording running = no replay coming, so close it out now instead of waiting on a webhook.
  await db.from("streams").update({ status: s.egress_id ? "processing" : "expired", ended_at: ended.toISOString(), expires_at: expires.toISOString() }).eq("id", streamId);
  // Counted on the creator's screen, for their own stats only
  const n = (v: unknown) => Math.min(Math.max(Math.round(Number(v)) || 0, 0), 1_000_000);
  const { error } = await db.from("streams").update({ peak_viewers: n(peak), comments_count: n(comments) }).eq("id", streamId);
  if (error) console.error("live stats", error.message);
  await endRoom(s.room_name); // stops egress; webhook flips to "ready"
  return NextResponse.json({ ok: true, expiresAt: expires.toISOString() });
}
