import { adminAccess } from "@/lib/admin-access";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { AI_USES } from "@/lib/ai-characters";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

const MAX = 15_000_000;

/** Admin: add an AI character (multipart: name, description, image, uses[]). Always starts on HOLD. */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await adminAccess();
  if (!me.ok) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const f = await req.formData();
  const name = String(f.get("name") ?? "").trim();
  const description = String(f.get("description") ?? "").trim().slice(0, 500);
  const uses = f.getAll("uses").map(String).filter((u) => (AI_USES as readonly string[]).includes(u));
  const image = f.get("image");
  if (name.length < 2) return NextResponse.json({ error: "Give the character a fictional name" }, { status: 400 });
  if (!(image instanceof File) || !image.type.startsWith("image/") || image.size === 0 || image.size > MAX)
    return NextResponse.json({ error: "Choose an image up to 15MB" }, { status: 400 });
  const bytes = Buffer.from(await image.arrayBuffer());
  const db = supabaseAdmin();
  const path = `${crypto.randomUUID()}-${image.name.replace(/[^\w.\-]+/g, "_").slice(-80)}`;
  const up = await db.storage.from("ai-character-images").upload(path, bytes, { contentType: image.type });
  if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 });
  const { error } = await db.from("ai_characters").insert({
    fictional_name: name, description, image_path: path, image_sha256: createHash("sha256").update(bytes).digest("hex"),
    allowed_uses: uses.length ? uses : ["gallery"], created_by: me.actorId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
