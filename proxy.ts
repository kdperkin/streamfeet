import { NextResponse, type NextRequest } from "next/server";

/**
 * CEO dashboard lock (2026-12-19). The dashboard lives at /ceo (moved from /admin).
 * Before the page even loads, the browser asks for a username and password.
 * Set them in Vercel (never in code): CEO_USERNAME and CEO_PASSWORD, then redeploy.
 * The signed-in account must ALSO be an admin (ADMIN_EMAILS), so this is a second lock, not the only one.
 * If the two env vars are missing, this lock is off and only the admin-account check applies.
 */
export function proxy(req: NextRequest) {
  const user = process.env.CEO_USERNAME, pass = process.env.CEO_PASSWORD;
  if (!user || !pass) return NextResponse.next();
  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    let decoded = "";
    try { decoded = atob(header.slice(6)); } catch { /* bad header */ }
    const i = decoded.indexOf(":");
    if (i > 0 && same(decoded.slice(0, i), user) && same(decoded.slice(i + 1), pass)) return NextResponse.next();
  }
  return new NextResponse("CEO login required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Streamfeet CEO", charset="UTF-8"' } });
}

/** Compare without stopping at the first wrong character. */
function same(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export const config = { matcher: ["/ceo", "/ceo/:path*"] };
