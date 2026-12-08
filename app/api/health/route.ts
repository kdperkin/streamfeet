import { NextResponse } from "next/server";
import { config, isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Open /api/health to check the site is connected to the database. Shows no secrets. */
export async function GET() {
  const host = config.supabaseUrl ? new URL(config.supabaseUrl).host : null;
  const serviceKey = !!process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (isDemo) return NextResponse.json({ database: "not connected (demo mode)", supabase: host, serviceKey });
  if (!serviceKey) return NextResponse.json({ database: "partly connected: SUPABASE_SERVICE_ROLE_KEY missing", supabase: host, serviceKey });
  const { count, error } = await supabaseAdmin().from("profiles").select("id", { count: "exact", head: true });
  return NextResponse.json(error
    ? { database: `error: ${error.message}`, supabase: host, serviceKey }
    : { database: "connected", supabase: host, serviceKey, accounts: count });
}
