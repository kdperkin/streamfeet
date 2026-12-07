import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

const REASONS = ["underage", "non_consensual", "stolen_content", "harassment", "spam", "other"];

/** POST { targetType, targetId, reason, details } — underage/non-consensual auto-hides content (DB trigger). */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!REASONS.includes(b.reason)) return NextResponse.json({ error: "Pick a reason" }, { status: 400 });
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { error } = await sb.from("reports").insert({ reporter_id: user.id, target_type: b.targetType,
    target_id: b.targetId, reason: b.reason, details: String(b.details ?? "").slice(0, 1000) });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
