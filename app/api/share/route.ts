import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { moderateText } from "@/lib/moderation";
import { supabaseServer } from "@/lib/supabase/server";

const FRIENDLY: Record<string, string> = {
  "creators only": "Only verified creators can share",
  "note not allowed": "That note isn't allowed",
  unavailable: "You can't share this one",
  "slow down": "That's 30 shares today. Try again tomorrow.",
};

/** POST { photoId?, creatorId, note } -> a creator shares a post, or shouts out a creator when there's no photoId. Fans are refused, here and in the database. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (!me.canPublish) return NextResponse.json({ error: FRIENDLY["creators only"] }, { status: 403 });
  const note = String(b.note ?? "").trim().slice(0, 200);
  if (!moderateText(note).allowed) return NextResponse.json({ error: FRIENDLY["note not allowed"] }, { status: 400 });
  const { data, error } = await (await supabaseServer()).rpc("share_creator", { p_photo: b.photoId ?? null, p_target: b.creatorId ?? null, p_note: note });
  if (error) {
    if (!FRIENDLY[error.message]) console.error("share", error.message);
    return NextResponse.json({ error: FRIENDLY[error.message] ?? "Couldn't share. Try again." }, { status: 400 });
  }
  return NextResponse.json({ ok: true, id: data });
}

/** DELETE { id } -> take a share down. Database rules allow it for the creator who shared and the creator it's about. */
export async function DELETE(req: Request) {
  const { id } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const { data, error } = await (await supabaseServer()).from("creator_shares").delete().eq("id", String(id ?? "")).select("id");
  if (error || !data?.length) return NextResponse.json({ error: "Couldn't remove it. Try again." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
