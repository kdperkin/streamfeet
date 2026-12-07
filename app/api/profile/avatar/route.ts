import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { moderateImage } from "@/lib/moderation";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/** Multipart: file (image up to 5MB) -> public avatars bucket */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const file = (await req.formData()).get("file") as File | null;
  if (!file || !file.type.startsWith("image/") || file.size > 5_000_000)
    return NextResponse.json({ error: "Pick an image up to 5MB" }, { status: 400 });
  const db = supabaseAdmin();
  const path = `${user.id}/avatar-${Date.now()}`;
  const { error } = await db.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!(await moderateImage(`avatars/${path}`)).allowed) {
    await db.storage.from("avatars").remove([path]);
    return NextResponse.json({ error: "That image isn't allowed" }, { status: 400 });
  }
  const url = db.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  await db.from("profiles").update({ avatar_url: url }).eq("id", user.id);
  return NextResponse.json({ ok: true, url });
}
