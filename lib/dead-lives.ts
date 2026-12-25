import { liveEnabled } from "@/lib/config";
import { missingRooms } from "@/lib/livekit";
import { supabaseAdmin } from "@/lib/supabase/server";

let last = 0;

/**
 * Closes lives whose room no longer exists in LiveKit (phone died, app closed without END).
 * The LiveKit webhook does this too when it is set up; this keeps empty lives off the site either way.
 * New lives get 3 minutes, because the row is saved before the room opens. Checks at most every 30 seconds per server.
 */
export async function closeDeadLives() {
  if (!liveEnabled || Date.now() - last < 30_000) return;
  last = Date.now();
  try {
    const db = supabaseAdmin();
    const { data } = await db.from("streams").select("id, room_name, egress_id").eq("status", "live")
      .lt("started_at", new Date(Date.now() - 3 * 60_000).toISOString()).limit(100);
    if (!data?.length) return;
    const gone = new Set(await missingRooms(data.map((s) => s.room_name)));
    for (const s of data.filter((x) => gone.has(x.room_name)))
      await db.from("streams").update({ status: s.egress_id ? "processing" : "expired", ended_at: new Date().toISOString() }).eq("id", s.id).eq("status", "live");
  } catch (e) { console.error("closing dead lives failed", e); }
}
