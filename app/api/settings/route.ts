import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { DEFAULT_SETTINGS, fromRow, toColumns } from "@/lib/settings";
import { supabaseServer } from "@/lib/supabase/server";

/** GET -> my settings.  PATCH { showInSearch?, allowDms?, readReceipts?, notifyMessages?, notifyLive? } */
export async function GET() {
  if (isDemo) return NextResponse.json(DEFAULT_SETTINGS);
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data, error } = await sb.from("user_settings").select("*").eq("user_id", user.id).maybeSingle();
  if (error) { console.error("settings read", error.message); return NextResponse.json({ error: "Couldn't load your settings. Try again." }, { status: 500 }); }
  return NextResponse.json(fromRow(data));
}

export async function PATCH(req: Request) {
  const cols = toColumns(await req.json().catch(() => ({})));
  if (!cols) return NextResponse.json({ error: "Invalid setting" }, { status: 400 });
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { error } = await sb.from("user_settings").upsert({ user_id: user.id, ...cols, updated_at: new Date().toISOString() });
  if (error) { console.error("settings save", error.message); return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}
