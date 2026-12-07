import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

export async function POST() {
  if (!isDemo) await (await supabaseServer()).auth.signOut();
  return NextResponse.json({ ok: true });
}
