import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { applySettings } from "@/lib/live-events";
import { DEFAULT_LIVE_SETTINGS, liveFromRow, liveToColumns } from "@/lib/live-settings";
import { updateMyRoom } from "@/lib/my-live";
import { supabaseServer } from "@/lib/supabase/server";
import { GIFTS } from "@/lib/types";

/** GET -> my live settings and my moderators. */
export async function GET() {
  if (isDemo) return NextResponse.json({ ...DEFAULT_LIVE_SETTINGS, goal: { gift: "rose", count: 20 }, moderators: [{ id: "f2", handle: "solemate", avatarUrl: null }] });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const [{ data, error }, { data: mods }] = await Promise.all([
    sb.from("live_settings").select("*").eq("user_id", me.id).maybeSingle(),
    sb.from("live_moderators").select("moderator_id, p:profiles!live_moderators_moderator_id_fkey(handle, avatar_url)").eq("creator_id", me.id).order("created_at"),
  ]);
  if (error) { console.error("live settings read", error.message); return NextResponse.json({ error: "Couldn't load your live settings. Try again." }, { status: 500 }); }
  return NextResponse.json({ ...liveFromRow(data), moderators: (mods ?? []).map((m: any) => ({ id: m.moderator_id, handle: m.p?.handle ?? "Unavailable account", avatarUrl: m.p?.avatar_url ?? null })) });
}

/** PATCH { whoCanComment?, blockedWords?, giftsOn?, goal? }. If I'm live, everyone's screen changes right away. */
export async function PATCH(req: Request) {
  const cols = liveToColumns(await req.json().catch(() => ({})), GIFTS.map((g) => g.id));
  if (!cols) return NextResponse.json({ error: "That setting isn't valid" }, { status: 400 });
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const { data, error } = await sb.from("live_settings").upsert({ user_id: me.id, ...cols, updated_at: new Date().toISOString() }).select().single();
  if (error) { console.error("live settings save", error.message); return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 }); }
  try { await updateMyRoom(me.id, (r) => applySettings(r, liveFromRow(data))); }
  catch (e) { console.error("live settings to room failed", e); return NextResponse.json({ error: "Saved, but your live didn't update. Try again." }, { status: 502 }); }
  return NextResponse.json({ ok: true });
}
