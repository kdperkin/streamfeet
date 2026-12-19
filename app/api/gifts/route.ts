import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** POST { streamId, giftId } — deducts from wallet, credits model (see send_gift in SQL). */
export async function POST(req: Request) {
  const { streamId, giftId } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  if (!(await getMe())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("send_gift", { p_stream: streamId, p_gift: giftId });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
