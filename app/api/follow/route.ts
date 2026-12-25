import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** GET -> creators I follow, newest first. */
export async function GET() {
  if (isDemo) return NextResponse.json([{ id: "m2", handle: "archqueen", displayName: "Arch Queen", avatarUrl: null }]);
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const { data, error } = await sb.from("follows").select("creator_id, p:profiles!follows_creator_id_fkey(handle, display_name, avatar_url)")
    .eq("follower_id", me.id).order("created_at", { ascending: false });
  if (error) { console.error("follows", error.message); return NextResponse.json({ error: "Couldn't load. Try again." }, { status: 500 }); }
  return NextResponse.json((data ?? []).map((f: any) => ({ id: f.creator_id, handle: f.p?.handle ?? null,
    displayName: f.p?.display_name || f.p?.handle || "Unavailable account", avatarUrl: f.p?.avatar_url ?? null })));
}

/** POST { creatorId, follow: boolean }. The database only allows following creators, and never someone blocked. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const row = { follower_id: me.id, creator_id: String(b.creatorId ?? "") };
  const { error } = b.follow ? await sb.from("follows").insert(row) : await sb.from("follows").delete().match(row);
  if (error && error.code !== "23505") { // 23505 = already following
    console.error("follow", error.message);
    return NextResponse.json({ error: "Couldn't follow this creator" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
