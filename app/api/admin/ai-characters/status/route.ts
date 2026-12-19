import { adminAccess } from "@/lib/admin-access";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Admin: release (needs provenance + agreement on file), hold, or retire an AI character. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await adminAccess();
  if (!me.ok) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const sb = supabaseAdmin();
  const { error } = await sb.rpc("set_ai_character_status", {
    p_id: b.id, p_status: b.status, p_prov_type: b.provenanceType ?? null, p_prov_ref: b.provenanceRef ?? null, p_notes: b.notes ?? null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
