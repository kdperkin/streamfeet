import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** DELETE { photoId } -> take my tag off another creator's post. */
export async function DELETE(req: Request) {
  const { photoId } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  if (!(await getMe())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { error } = await (await supabaseServer()).rpc("untag_me", { p_photo: photoId });
  if (error) { console.error("untag", error.message); return NextResponse.json({ error: "Couldn't remove the tag. Try again." }, { status: 400 }); }
  return NextResponse.json({ ok: true });
}
