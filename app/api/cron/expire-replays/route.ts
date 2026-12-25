import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Deletes replay videos that a creator deleted or that no longer fit in their saved hours. Run daily (vercel.json cron or any scheduler):
 *   GET /api/cron/expire-replays  with header  Authorization: Bearer $CRON_SECRET
 * The database also flips status to "expired" every 15 min via pg_cron, so expired replays
 * disappear from profiles even if this job is late.
 */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (isDemo) return NextResponse.json({ deleted: 0, demo: true });
  const db = supabaseAdmin();
  await db.rpc("expire_replays");
  const { data: all } = await db.from("streams").select("id, replay_path")
    .in("status", ["expired", "removed"]).not("replay_path", "is", null).limit(500);
  // Keep the video while someone's safety report about that live is still open
  const { data: open, error: e2 } = await db.from("reports").select("target_id").eq("target_type", "stream").eq("status", "open").in("target_id", (all ?? []).map((r) => r.id));
  if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
  const held = new Set((open ?? []).map((r) => r.target_id));
  const rows = (all ?? []).filter((r) => !held.has(r.id));
  const paths = (rows ?? []).map((r) => r.replay_path as string);
  if (paths.length) {
    await db.storage.from(process.env.RECORDINGS_S3_BUCKET ?? "replays").remove(paths);
    await db.from("streams").update({ replay_path: null }).in("id", (rows ?? []).map((r) => r.id));
  }
  return NextResponse.json({ deleted: paths.length });
}
