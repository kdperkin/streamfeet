import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Older-style email links (?code=...). The code only works in the same browser that signed up,
 * so if it fails we send people to log in. Their email is usually confirmed by then anyway.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL(url.searchParams.get("error") ? "/login?notice=link-expired" : "/login", url.origin));
  const sb = await supabaseServer();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?notice=confirmed", url.origin));
  const { data: { user } } = await sb.auth.getUser();
  const { data: p } = user ? await sb.from("profiles").select("id").eq("id", user.id).maybeSingle() : { data: null };
  return NextResponse.redirect(new URL(p ? "/" : "/onboarding", url.origin));
}
