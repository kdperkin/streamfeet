import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { moderateImage, moderateText } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Multipart: file (full photo), preview (blurred jpg made in the browser), caption, price */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me?.canPublish) return NextResponse.json({ error: "Verify your ID and accept consent first" }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file") as File | null;
  const preview = form.get("preview") as File | null;
  const caption = String(form.get("caption") ?? "").slice(0, 200);
  const price = Math.round(Number(form.get("price")) * 100);
  if (!file || !preview) return NextResponse.json({ error: "Missing photo" }, { status: 400 });
  if (!file.type.startsWith("image/") || file.size > 15_000_000) return NextResponse.json({ error: "Images up to 15MB" }, { status: 400 });
  if (!(price >= 100 && price <= 50000)) return NextResponse.json({ error: "Price $1–$500" }, { status: 400 });
  if (!moderateText(caption).allowed) return NextResponse.json({ error: "Caption not allowed" }, { status: 400 });

  const db = supabaseAdmin();
  const id = crypto.randomUUID();
  const full = `${me.id}/${id}`, prev = `${me.id}/${id}.jpg`;
  await db.storage.from("photos").upload(full, file, { contentType: file.type });
  await db.storage.from("previews").upload(prev, preview, { contentType: "image/jpeg" });
  const mod = await moderateImage(full);
  const status = !mod.allowed ? "rejected" : mod.needsHumanReview ? "pending_review" : "approved";
  const { error } = await db.from("photos").insert({ id, model_id: me.id, storage_path: full, preview_path: prev, caption, price_cents: price, status });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, status });
}
