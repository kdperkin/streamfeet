import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { updateMyRoom } from "@/lib/my-live";
import { supabaseAdmin } from "@/lib/supabase/server";

/** DELETE { userId } — takes away someone's moderator role. New moderators are picked from the chat during a live. */
export async function DELETE(req: Request) {
  const { userId } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { error } = await supabaseAdmin().from("live_moderators").delete().match({ creator_id: me.id, moderator_id: String(userId ?? "") });
  if (error) { console.error("moderator remove", error.message); return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 }); }
  try { await updateMyRoom(me.id, (r) => ({ ...r, mods: r.mods.filter((x) => x !== userId) })); }
  catch (e) { console.error("moderator to room failed", e); return NextResponse.json({ error: "Removed, but your live didn't update. Try again." }, { status: 502 }); }
  return NextResponse.json({ ok: true });
}
