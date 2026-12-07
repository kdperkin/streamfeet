import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Model removes one of their own photos. Buyers who already paid keep access to it via purchases. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const db = supabaseAdmin();
  const { data: p } = await db.from("photos").select("model_id, preview_path").eq("id", id).single();
  if (!p || p.model_id !== me.id) return NextResponse.json({ error: "Not your photo" }, { status: 403 });
  await db.from("photos").update({ status: "removed" }).eq("id", id);
  if (p.preview_path) await db.storage.from("previews").remove([p.preview_path]);
  return NextResponse.json({ ok: true });
}
