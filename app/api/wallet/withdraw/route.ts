import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** Model withdraws everything available (past the 7-day hold). Admin sends it and marks it paid. */
export async function POST() {
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("request_payout");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, payoutId: data });
}
