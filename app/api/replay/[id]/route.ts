import { fanPass } from "@/lib/affiliate-access";
import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/** Redirects to a 1-hour signed URL for one of the creator's saved replays. ?check=1 only says if it's unlocked. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (isDemo) return NextResponse.json({ error: "No video in demo mode" }, { status: 404 });
  const db = supabaseAdmin();
  const { data: s } = await db.from("streams").select("status, model_id, replay_path, access, price_cents").eq("id", id).single();
  if (s?.access === "paid") {
    const { data: { user } } = await (await supabaseServer()).auth.getUser();
    const { data: ok } = user ? await db.rpc("has_stream_access", { p_stream: id, p_user: user.id }) : { data: false };
    if (!ok && !(user && await fanPass(user.id,s.model_id))) return NextResponse.json({ error: "Locked replay", locked: true, priceCents: s.price_cents }, { status: 402 });
  }
  if (!s || s.status !== "ready" || !s.replay_path)
    return NextResponse.json({ error: "Replay not available" }, { status: 410 });
  if (new URL(req.url).searchParams.has("check")) return NextResponse.json({ ok: true });
  const { data } = await db.storage.from(process.env.RECORDINGS_S3_BUCKET ?? "replays").createSignedUrl(s.replay_path, 3600);
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
