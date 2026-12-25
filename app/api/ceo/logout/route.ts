import { NextResponse } from "next/server";
import { CEO_COOKIE } from "@/lib/ceo-session";
import { CEO_BAR_COOKIE, isCeoViewEmail } from "@/lib/ceo-views";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

export async function POST() {
  // Also leave the owner's fan/creator account, but never sign out someone's own account.
  if (!isDemo) {
    const sb = await supabaseServer();
    const { data: { user } } = await sb.auth.getUser();
    if (isCeoViewEmail(user?.email)) await sb.auth.signOut({ scope: "local" });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CEO_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  res.cookies.set(CEO_BAR_COOKIE, "", { secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
