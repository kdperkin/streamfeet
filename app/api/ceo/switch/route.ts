import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { CEO_COOKIE, verifyCeoToken } from "@/lib/ceo-session";
import { CEO_BAR_COOKIE, ceoViewLogin } from "@/lib/ceo-views";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** POST { view: "fan" | "creator" } -> signs this browser in to the owner's own fan or creator account. CEO login only. */
export async function POST(req: Request) {
  const store = await cookies();
  if (!(await verifyCeoToken(store.get(CEO_COOKIE)?.value))) return NextResponse.json({ error: "Sign in to the CEO dashboard first." }, { status: 401 });
  const { view } = await req.json().catch(() => ({}));
  if (view !== "fan" && view !== "creator") return NextResponse.json({ error: "Pick fan or creator." }, { status: 400 });
  if (!isDemo) {
    const login = ceoViewLogin(view);
    if (!login) return NextResponse.json({ error: `The ${view} account isn't set up in Vercel yet.` }, { status: 503 });
    const { error } = await (await supabaseServer()).auth.signInWithPassword(login);
    if (error) return NextResponse.json({ error: `Couldn't open the ${view} account. Try again.` }, { status: 502 });
  }
  store.set(CEO_BAR_COOKIE, view, { secure: true, sameSite: "lax", path: "/", maxAge: 12 * 3600 });
  return NextResponse.json({ ok: true });
}
