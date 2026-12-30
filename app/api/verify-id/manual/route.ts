import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

const MAX = 10_000_000;
const ok = (f: FormDataEntryValue | null): f is File => f instanceof File && f.size > 0 && f.size <= MAX && ["image/jpeg","image/png","image/webp","image/avif"].includes(f.type);

/** GET -> my latest submission status.  POST multipart: front, back (optional), selfie */
export async function GET() {
  if (isDemo) return NextResponse.json({ status: "none", demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data, error } = await sb.from("id_verifications").select("status, reject_reason, created_at")
    .eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) return NextResponse.json({ error: "Status unavailable" }, {status:503});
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
  if (!ok(front) || !ok(selfie)) return NextResponse.json({ error: "Add a photo of your ID and a selfie holding it (JPEG, PNG, WebP or AVIF up to 10MB)" }, { status: 400 });

  const base = `${user.id}/${crypto.randomUUID()}`;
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
    const { error } = await db.rpc("submit_creator_documents", {
      person:user.id, front_file:row.front_path, back_file:row.back_path, selfie_file:row.selfie_path,
    });
    if (error) throw error;
  } catch {
    return NextResponse.json({ error: "Submission could not be confirmed. Refresh to check your status." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
