import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (code) {
    const sb = await supabaseServer();
    await sb.auth.exchangeCodeForSession(code);
    const { data: { user } } = await sb.auth.getUser();
    const { data: p } = user ? await sb.from("profiles").select("id").eq("id", user.id).maybeSingle() : { data: null };
    return NextResponse.redirect(new URL(p ? "/" : "/onboarding", url.origin));
  }
  return NextResponse.redirect(new URL("/login", url.origin));
}
