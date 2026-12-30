import { fanPass } from "@/lib/affiliate-access";
import { after, NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo, liveEnabled, recordingEnabled } from "@/lib/config";
import { applySettings, EMPTY_ROOM } from "@/lib/live-events";
import { liveFromRow } from "@/lib/live-settings";
import { createRoom, makeToken, startRecording, wsUrl } from "@/lib/livekit";
import { moderateText } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * POST { action: "start", title, access: "free"|"paid", priceCents } -> model goes live (creates stream + starts recording)
 * POST { action: "watch", streamId }     -> viewer token
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ demo: true, streamId: body.streamId ?? "demo-live" });
  if (!liveEnabled) return NextResponse.json({ error: "Live streaming isn't switched on yet" }, { status: 503 });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const db = supabaseAdmin();

  if (body.action === "start") {
    if (!me.canPublish) return NextResponse.json({ error: "Finish ID verification and consent before going live" }, { status: 403 });
    const title = String(body.title ?? "").slice(0, 80);
    if (!moderateText(title).allowed) return NextResponse.json({ error: "Title not allowed" }, { status: 400 });
    const access = body.access === "paid" ? "paid" : "free";
    const priceCents = access === "paid" ? Math.round(Number(body.priceCents)) : null;
    if (access === "paid" && !(priceCents! >= 100 && priceCents! <= 10000))
      return NextResponse.json({ error: "Set a price between $1 and $100" }, { status: 400 });
    // One live at a time per model
    await db.from("streams").update({ status: "processing", ended_at: new Date().toISOString() })
      .eq("model_id", me.id).eq("status", "live");
    const room = `live_${me.id.slice(0, 8)}_${Date.now()}`;
    const { data: stream, error } = await db.from("streams")
      .insert({ model_id: me.id, room_name: room, title, access, price_cents: priceCents }).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    let token: string;
    try {
      // The creator's saved live settings. If they can't be read, the live starts with the defaults.
      const [{ data: set }, { data: mods }] = await Promise.all([
        db.from("live_settings").select("*").eq("user_id", me.id).maybeSingle(),
        db.from("live_moderators").select("moderator_id").eq("creator_id", me.id),
      ]);
      await createRoom(room, { ...applySettings(EMPTY_ROOM, liveFromRow(set)), mods: (mods ?? []).map((m) => m.moderator_id) });
      token = await makeToken({ identity: me.id, name: me.handle, room, publish: true });
    } catch (e) {
      console.error("livekit start failed", e);
      await db.from("streams").update({ status: "expired", ended_at: new Date().toISOString() }).eq("id", stream.id);
      return NextResponse.json({ error: "Live service unavailable. Try again in a minute." }, { status: 502 });
    }
    // Start the replay recording after the response is sent (only when a bucket is set up).
    if (recordingEnabled) {
      after(() => startRecording(room, stream.id)
        .then((egressId) => db.from("streams").update({ egress_id: egressId }).eq("id", stream.id))
        .catch((e) => console.error("egress start failed", e)));
    }
    return NextResponse.json({ token, url: wsUrl(), streamId: stream.id });
  }

  if (body.action === "watch") {
    const { data: s } = await db.from("streams").select("room_name, model_id, status").eq("id", body.streamId).single();
    if (!s || s.status !== "live") return NextResponse.json({ error: "Stream is not live" }, { status: 404 });
    const { data: blocked } = await db.from("blocks").select("blocker_id")
      .eq("blocker_id", s.model_id).eq("blocked_id", me.id).maybeSingle();
    if (blocked) return NextResponse.json({ error: "Unavailable" }, { status: 403 });
    // Paid live: viewer needs a ticket (bought from wallet or by card)
    const { data: allowed } = await db.rpc("has_stream_access", { p_stream: body.streamId, p_user: me.id });
    if (!allowed && !(await fanPass(me.id, s.model_id))) return NextResponse.json({ needsTicket: true, error: "This is a paid live" }, { status: 402 });
    // For the creator's stats: each person counts once per live
    if (me.id !== s.model_id) after(async () => {
      const { error } = await db.from("live_views").upsert({ stream_id: body.streamId, user_id: me.id }, { ignoreDuplicates: true });
      if (error) console.error("live view", error.message);
    });
    const token = await makeToken({ identity: me.id, name: me.handle, room: s.room_name, publish: false });
    return NextResponse.json({ token, url: wsUrl() });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
