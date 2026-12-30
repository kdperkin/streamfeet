import { fanPass } from "@/lib/affiliate-access";
import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/**
 * GET: the full photo/video as a 10-minute link, if it's free, bought, or yours. Otherwise { locked, priceCents }.
 * POST: unlock it with wallet coins.
 * Storage rules decide access (migration 0010), so this works with the viewer's own session.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (isDemo) return NextResponse.json({ locked: true, priceCents: 800, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const { data: p } = await sb.from("photos").select("status, model_id, storage_path, price_cents, media_type").eq("id", id).maybeSingle();
  if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!user) return NextResponse.json({ locked: true, login: true, priceCents: p.price_cents }, { status: 401 });
  const complimentary = p.status === "approved" && p.price_cents > 0 && await fanPass(user.id,p.model_id);
  const { data } = await (complimentary ? supabaseAdmin() : sb).storage.from("photos").createSignedUrl(p.storage_path, 600);
  if (!data?.signedUrl) return NextResponse.json({ locked: true, priceCents: p.price_cents, mediaType: p.media_type }, { status: 402 });
  return NextResponse.json({ url: data.signedUrl, mediaType: p.media_type });
}

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Log in first" }, { status: 401 });
  const { error } = await sb.rpc("buy_photo_with_wallet", { p_photo: id });
  if (error) return NextResponse.json({ error: error.message === "insufficient balance" ? "Not enough coins. Load more on your dashboard." : error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
