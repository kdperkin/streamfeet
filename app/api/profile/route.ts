import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { moderateText } from "@/lib/moderation";
import { supabaseServer } from "@/lib/supabase/server";

/** PATCH { handle?, displayName?, bio? } */
export async function PATCH(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const patch: Record<string, string> = {};
  if (b.handle !== undefined) {
    const h = String(b.handle).toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(h)) return NextResponse.json({ error: "Handle: 3–24 letters, numbers or _" }, { status: 400 });
    patch.handle = h;
  }
  if (b.displayName !== undefined) patch.display_name = String(b.displayName).slice(0, 40);
  if (b.bio !== undefined) patch.bio = String(b.bio).slice(0, 300);
  if (!moderateText(Object.values(patch).join(" ")).allowed) return NextResponse.json({ error: "That text isn't allowed" }, { status: 400 });
  const { error } = await sb.from("profiles").update(patch).eq("id", user.id);
  if (error) return NextResponse.json({ error: error.code === "23505" ? "That handle is taken" : "Couldn't save. Please try again." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
