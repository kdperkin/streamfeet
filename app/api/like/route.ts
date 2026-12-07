import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** POST { type: "stream", id, taps } (batched live taps) or { type: "photo", id, liked } */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (b.type === "stream") {
    await sb.rpc("tap_like", { p_stream: b.id, p_taps: Number(b.taps) || 1 });
  } else if (b.type === "photo") {
    if (b.liked) await sb.from("likes").upsert({ user_id: user.id, target_type: "photo", target_id: b.id });
    else await sb.from("likes").delete().match({ user_id: user.id, target_type: "photo", target_id: b.id });
  }
  return NextResponse.json({ ok: true });
}
