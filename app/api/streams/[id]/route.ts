import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** DELETE — the creator deletes one of their own saved lives. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("delete_my_live", { p_stream: id });
  if (error) { console.error("delete live", error.message); return NextResponse.json({ error: "Couldn't delete this live. Try again." }, { status: 400 }); }
  return NextResponse.json({ ok: true });
}

/** Creator sets one of their lives/replays to free or locked. POST { access: "free"|"paid", priceCents } */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("set_stream_access", { p_stream: id, p_access: b.access === "paid" ? "paid" : "free",
    p_price: b.access === "paid" ? Math.round(Number(b.priceCents)) : null });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
