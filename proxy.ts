import { NextResponse, type NextRequest } from "next/server";
import { CEO_COOKIE, ceoLoginConfigured, verifyCeoToken } from "@/lib/ceo-session";

/**
 * CEO dashboard lock. When CEO_USERNAME and CEO_PASSWORD are set in Vercel, every /ceo page needs the
 * CEO sign-in at /ceo/login (no Supabase account needed). If they aren't set, an admin account still gets in.
 */
export async function proxy(req: NextRequest) {
  if (!ceoLoginConfigured() || req.nextUrl.pathname === "/ceo/login") return NextResponse.next();
  if (await verifyCeoToken(req.cookies.get(CEO_COOKIE)?.value)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/ceo/login";
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/ceo", "/ceo/:path*"] };
