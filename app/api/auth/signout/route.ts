import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** Logs out this device only. "Log out of all other devices" is in Settings > Password and security. */
export async function POST() {
  if (!isDemo) await (await supabaseServer()).auth.signOut({ scope: "local" });
  return NextResponse.json({ ok: true });
}
