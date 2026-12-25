import { adminAccess } from "@/lib/admin-access";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";
import { liveEnabled } from "@/lib/config";
import { endRoom } from "@/lib/livekit";

/** POST { kind: "photo"|"report"|"payout"|"ban"|"stream", id, action, ref? } — admin only */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await adminAccess();
  if (!me.ok) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  const db = supabaseAdmin();
  if (b.kind === "photo") await db.from("photos").update({ status: b.action === "approve" ? "approved" : "rejected" }).eq("id", b.id);
  if (b.kind === "report") await db.from("reports").update({ status: b.action === "action" ? "actioned" : "dismissed" }).eq("id", b.id);
  if (b.kind === "report" && b.action === "action") {
    const { data: r } = await db.from("reports").select("target_type, target_id").eq("id", b.id).maybeSingle();
    if (r?.target_type === "share") await db.from("creator_shares").update({ removed: true }).eq("id", r.target_id);
  }
  if (b.kind === "payout") await db.rpc("settle_payout", { p_id: b.id, p_paid: b.action === "paid", p_ref: b.ref ?? null });
  if (b.kind === "ban") await db.from("profiles").update({ is_banned: true }).eq("id", b.id);
  if (b.kind === "stream" && b.action === "end") {
    // Live check: admin cuts a live off. The room closes for everyone and the replay is hidden.
    const { data: s } = await db.from("streams").update({ status: "removed", ended_at: new Date().toISOString() })
      .eq("id", b.id).select("room_name, model_id").maybeSingle();
    if (s?.room_name && liveEnabled) await endRoom(s.room_name);
  }
  return NextResponse.json({ ok: true });
}
