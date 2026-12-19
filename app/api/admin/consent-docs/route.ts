import { adminAccess } from "@/lib/admin-access";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

const MAX = 20_000_000;

/**
 * Admin-only: attach a creator's separately signed consent form (PDF) to their account, for records.
 * An upload NEVER ticks boxes or marks the creator as consented: only their in-app signature does that.
 *   POST multipart: handle, file (PDF), note (optional)
 *   GET  ?id=<document id>  -> redirects to a 5-minute private link
 */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await adminAccess();
  if (!me.ok) return NextResponse.json({ error: "Admins only" }, { status: 403 });

  const form = await req.formData();
  const handle = String(form.get("handle") ?? "").trim().replace(/^@/, "").toLowerCase();
  const note = String(form.get("note") ?? "").slice(0, 500) || null;
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX)
    return NextResponse.json({ error: "Choose a PDF up to 20MB" }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "That file isn't a PDF" }, { status: 400 });

  const db = supabaseAdmin();
  const { data: prof } = await db.from("profiles").select("id, handle, role").eq("handle", handle).maybeSingle();
  if (!prof) return NextResponse.json({ error: `No account with handle @${handle}` }, { status: 404 });
  if (prof.role !== "model") return NextResponse.json({ error: `@${handle} is not a creator account` }, { status: 400 });

  const safeName = file.name.replace(/[^\w.\- ]+/g, "_").slice(-120) || "consent.pdf";
  const path = `${prof.id}/${Date.now()}-${safeName}`;
  const { error: upErr } = await db.storage.from("consent-docs").upload(path, bytes, { contentType: "application/pdf" });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
  const { error } = await db.from("creator_consent_documents").insert({
    user_id: prof.id, handle: prof.handle, file_path: path, file_name: safeName,
    file_sha256: createHash("sha256").update(bytes).digest("hex"), size_bytes: bytes.length,
    note, uploaded_by: me.actorId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (isDemo) return new Response("Demo mode: no real files are stored.", { status: 404 });
  const me = await adminAccess();
  if (!me.ok) return new Response("Admins only", { status: 403 });
  const db = supabaseAdmin();
  const { data: doc } = await db.from("creator_consent_documents").select("file_path").eq("id", id).maybeSingle();
  if (!doc) return new Response("Not found", { status: 404 });
  const { data } = await db.storage.from("consent-docs").createSignedUrl(doc.file_path, 300);
  if (!data?.signedUrl) return new Response("Could not open file", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
