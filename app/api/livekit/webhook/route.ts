import { NextResponse } from "next/server";
import { WebhookReceiver } from "livekit-server-sdk";
import { config } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Point LiveKit Cloud → Settings → Webhooks at /api/livekit/webhook */
export async function POST(req: Request) {
  if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET)
    return NextResponse.json({ error: "LiveKit not configured" }, { status: 503 });
  const receiver = new WebhookReceiver(process.env.LIVEKIT_API_KEY!, process.env.LIVEKIT_API_SECRET!);
  const raw = await req.text();
  let event;
  try { event = await receiver.receive(raw, req.headers.get("authorization") ?? ""); }
  catch { return NextResponse.json({ error: "bad signature" }, { status: 401 }); }
  const db = supabaseAdmin();

  // Phone closed / connection dropped without tapping End
  if (event.event === "room_finished" && event.room) {
    const ended = new Date();
    const patch = { ended_at: ended.toISOString(), expires_at: new Date(ended.getTime() + config.replayTtlDays * 86400_000).toISOString() };
    // With a recording: wait for egress_ended. Without one: nothing to replay.
    await db.from("streams").update({ ...patch, status: "processing" })
      .eq("room_name", event.room.name).eq("status", "live").not("egress_id", "is", null);
    await db.from("streams").update({ ...patch, status: "expired" })
      .eq("room_name", event.room.name).eq("status", "live").is("egress_id", null);
  }

  // Recording uploaded → replay visible on profile until expires_at
  if (event.event === "egress_ended" && event.egressInfo) {
    const info = event.egressInfo;
    const file = info.fileResults?.[0];
    await db.from("streams").update({
      status: file ? "ready" : "expired",
      replay_path: file?.filename ?? null,
    }).eq("egress_id", info.egressId).neq("status", "removed");
  }
  return NextResponse.json({ ok: true });
}
