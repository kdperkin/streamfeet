import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

const MAX = 10_000_000;
const ok = (f: FormDataEntryValue | null): f is File => f instanceof File && f.size > 0 && f.size <= MAX && f.type.startsWith("image/");

/** GET -> my latest submission status.  POST multipart: front, back (optional), selfie */
export async function GET() {
  if (isDemo) return NextResponse.json({ status: "none", demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data } = await sb.from("id_verifications").select("status, reject_reason, created_at")
    .eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return NextResponse.json(data ?? { status: "none" });
}

export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const db = supabaseAdmin();
  const { data: prof } = await db.from("profiles").select("role, id_verification_status").eq("id", user.id).single();
  if (prof?.role !== "model") return NextResponse.json({ error: "Creators only" }, { status: 403 });
  if (prof.id_verification_status === "verified") return NextResponse.json({ error: "You're already verified" }, { status: 400 });
  const { data: open } = await db.from("id_verifications").select("id").eq("user_id", user.id).eq("status", "submitted").maybeSingle();
  if (open) return NextResponse.json({ error: "Your ID is already being reviewed" }, { status: 400 });

  const form = await req.formData();
  const front = form.get("front"), back = form.get("back"), selfie = form.get("selfie");
  if (!ok(front) || !ok(selfie)) return NextResponse.json({ error: "Add a photo of your ID and a selfie holding it (images up to 10MB)" }, { status: 400 });

  const base = `${user.id}/${Date.now()}`;
  const up = async (name: string, f: File) => {
    const { error } = await db.storage.from("id-docs").upload(`${base}-${name}`, f, { contentType: f.type });
    if (error) throw error;
    return `${base}-${name}`;
  };
  try {
    const row = {
      user_id: user.id,
      front_path: await up("front", front),
      back_path: ok(back) ? await up("back", back) : null,
      selfie_path: await up("selfie", selfie),
    };
    await db.from("id_verifications").insert(row);
    await db.from("profiles").update({ id_verification_status: "pending" }).eq("id", user.id);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Upload failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
