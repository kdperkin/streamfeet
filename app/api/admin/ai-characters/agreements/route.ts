import { adminAccess } from "@/lib/admin-access";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

const MAX = 20_000_000;

/**
 * Admin: AI Character IP and Commercial Use Authorization Agreements. Stored in their own private
 * bucket and table, never with human performer consent forms.
 *   POST multipart: file (PDF), title, characterId (blank = covers all characters), effectiveDate,
 *                   executed (checkbox: signed by an authorized Manitech representative), signedBy, note
 * Only an executed agreement counts toward releasing a character.
 *   GET  ?id=  -> 5-minute private link
 */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await adminAccess();
  if (!me.ok) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const f = await req.formData();
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX) return NextResponse.json({ error: "Choose a PDF up to 20MB" }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "That file isn't a PDF" }, { status: 400 });
  const title = String(f.get("title") ?? "").trim() || "AI Character IP and Commercial Use Authorization Agreement";
  const characterId = String(f.get("characterId") ?? "") || null;
  const effective = String(f.get("effectiveDate") ?? "") || null;
  const executed = f.get("executed") === "on";
  const signedBy = String(f.get("signedBy") ?? "").trim().slice(0, 200) || null;
  if (executed && !signedBy) return NextResponse.json({ error: "Who signed it for Manitech? Add their name and title." }, { status: 400 });
  const name = file.name.replace(/[^\w.\- ]+/g, "_").slice(-120) || "agreement.pdf";
  const db = supabaseAdmin();
  const path = `${characterId ?? "all"}/${Date.now()}-${name}`;
  const up = await db.storage.from("ai-character-agreements").upload(path, bytes, { contentType: "application/pdf" });
  if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 });
  const { error } = await db.from("ai_character_agreements").insert({
    character_id: characterId, title, executed, signed_by: signedBy, effective_date: effective, file_path: path, file_name: name,
    file_sha256: createHash("sha256").update(bytes).digest("hex"), size_bytes: bytes.length,
    note: String(f.get("note") ?? "").slice(0, 500) || null, uploaded_by: me.actorId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function GET(req: Request) {
  if (isDemo) return new Response("Demo mode: no real files are stored.", { status: 404 });
  const me = await adminAccess();
  if (!me.ok) return new Response("Admins only", { status: 403 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const db = supabaseAdmin();
  const { data: doc } = await db.from("ai_character_agreements").select("file_path").eq("id", id).maybeSingle();
  if (!doc) return new Response("Not found", { status: 404 });
  const { data } = await db.storage.from("ai-character-agreements").createSignedUrl(doc.file_path, 300);
  return data?.signedUrl ? NextResponse.redirect(data.signedUrl) : new Response("Could not open file", { status: 500 });
}
