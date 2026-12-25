import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Creator removes one of their own posts, which frees its storage. The database refuses to delete the full file
 * when a fan already bought it or a report needs it (can_delete_media, migration 0011), so buyers keep access.
 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const { data: p, error } = await sb.from("photos").update({ status: "removed" }).eq("id", id).eq("model_id", me.id)
    .select("storage_path, preview_path").maybeSingle();
  if (error) { console.error("remove post", error.message); return NextResponse.json({ error: "Couldn't delete that post. Try again." }, { status: 500 }); }
  if (!p) return NextResponse.json({ error: "Not your photo" }, { status: 403 });
  await sb.storage.from("photos").remove([p.storage_path]);
  if (p.preview_path) await sb.storage.from("previews").remove([p.preview_path]);
  return NextResponse.json({ ok: true });
}
