import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** GET -> accounts I blocked. */
export async function GET() {
  if (isDemo) return NextResponse.json([{ id: "f9", handle: "spammer_01", displayName: "spammer_01", avatarUrl: null }]);
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data, error } = await sb.from("blocks").select("blocked_id, p:profiles!blocks_blocked_id_fkey(handle, display_name, avatar_url)")
    .eq("blocker_id", user.id).order("created_at", { ascending: false });
  if (error) { console.error("blocks", error.message); return NextResponse.json({ error: "Couldn't load blocked accounts. Try again." }, { status: 500 }); }
  // A banned account's profile isn't readable, but it can still be unblocked
  return NextResponse.json((data ?? []).map((b: any) => ({ id: b.blocked_id, handle: b.p?.handle ?? null,
    displayName: b.p?.display_name || b.p?.handle || "Unavailable account", avatarUrl: b.p?.avatar_url ?? null })));
}

/** POST { userId, block: boolean } */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { error } = b.block
    ? await sb.from("blocks").upsert({ blocker_id: user.id, blocked_id: b.userId }, { ignoreDuplicates: true })
    : await sb.from("blocks").delete().match({ blocker_id: user.id, blocked_id: b.userId });
  if (error) { console.error("block", error.message); return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 400 }); }
  return NextResponse.json({ ok: true });
}
