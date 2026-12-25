import { liveEnabled } from "./config";
import type { RoomState } from "./live-events";
import { getRoomState, setRoomState } from "./livekit";
import { supabaseAdmin } from "./supabase/server";

/** If this creator is live right now, changes what everyone in their live sees. Does nothing when they aren't. */
export async function updateMyRoom(creatorId: string, change: (s: RoomState) => RoomState) {
  if (!liveEnabled) return;
  const { data: live } = await supabaseAdmin().from("streams").select("room_name").eq("model_id", creatorId).eq("status", "live")
    .order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (live) await setRoomState(live.room_name, change(await getRoomState(live.room_name)));
}
