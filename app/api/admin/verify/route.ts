import { adminAccess } from "@/lib/admin-access";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/** POST { id, approve, legalName, dob, idType, last4, expiry, reason } — admin only. Runs as the admin so the reviewer is recorded. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await adminAccess();
  if (!me.ok) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const sb = supabaseAdmin();
  const { error } = await sb.rpc("review_id", {
    p_id: b.id, p_approve: !!b.approve, p_legal_name: b.legalName || null, p_dob: b.dob || null,
    p_id_type: b.idType || null, p_last4: b.last4 || null, p_expiry: b.expiry || null, p_reason: b.reason || null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
