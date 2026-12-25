import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { moderateText } from "@/lib/moderation";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Save a post after the browser uploaded the files straight to storage (big videos can't go through Vercel).
 * JSON { id, ext, mediaType: "photo"|"video", caption, priceCents (0 = free) }
 * Files: photos/<uid>/<id>.<ext> (full, private) and previews/<uid>/<id>.jpg (blurred, or clear when free).
 * Uses the creator's own session, so database rules apply: new posts wait for review in the CEO dashboard.
 */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me?.canPublish) return NextResponse.json({ error: "Verify your ID and sign the creator agreement first" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? "");
  const ext = String(b.ext ?? "").toLowerCase();
  const mediaType = b.mediaType === "video" ? "video" : "photo";
  const caption = String(b.caption ?? "").slice(0, 200);
  const price = Math.round(Number(b.priceCents));
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[a-z0-9]{2,5}$/.test(ext)) return NextResponse.json({ error: "Bad upload" }, { status: 400 });
  if (!(price === 0 || (price >= 100 && price <= 50000))) return NextResponse.json({ error: "Free, or a price from $1 to $500" }, { status: 400 });
  if (!moderateText(caption).allowed) return NextResponse.json({ error: "Caption not allowed" }, { status: 400 });

  const sb = await supabaseServer();
  const { error } = await sb.from("photos").insert({ id, model_id: me.id, storage_path: `${me.id}/${id}.${ext}`,
    preview_path: `${me.id}/${id}.jpg`, caption, price_cents: price, media_type: mediaType, status: "pending_review" });
  if (error) {
    // Not saved: remove the uploaded files so they don't use up the creator's storage.
    await Promise.all([sb.storage.from("photos").remove([`${me.id}/${id}.${ext}`]), sb.storage.from("previews").remove([`${me.id}/${id}.jpg`])]);
    if (error.message.includes("plan_full")) return NextResponse.json({ planFull: true, error: error.message.includes("posts")
      ? "You've used all the posts in your plan. Get Creator Pro to add more, or delete an old post."
      : "This file doesn't fit in your storage. Get Creator Pro for more space, or delete an old post." }, { status: 402 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, status: "pending_review" });
}
