import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** POST { userId, block: boolean } */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (b.block) await sb.from("blocks").upsert({ blocker_id: user.id, blocked_id: b.userId });
  else await sb.from("blocks").delete().match({ blocker_id: user.id, blocked_id: b.userId });
  return NextResponse.json({ ok: true });
}
