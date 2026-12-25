import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Deletes replay videos that are no longer one of a creator's 3 newest lives. Run daily (vercel.json cron or any scheduler):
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
  const { data: rows } = await db.from("streams").select("id, replay_path")
    .in("status", ["expired", "removed"]).not("replay_path", "is", null).limit(500);
  const paths = (rows ?? []).map((r) => r.replay_path as string);
  if (paths.length) {
    await db.storage.from(process.env.RECORDINGS_S3_BUCKET ?? "replays").remove(paths);
    await db.from("streams").update({ replay_path: null }).in("id", (rows ?? []).map((r) => r.id));
  }
  return NextResponse.json({ deleted: paths.length });
}
