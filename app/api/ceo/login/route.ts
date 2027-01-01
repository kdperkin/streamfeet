import { NextResponse } from "next/server";
import { CEO_COOKIE, ceoLoginConfigured, findCeoAccount, makeCeoToken } from "@/lib/ceo-session";

const tries = new Map<string, { n: number; t: number }>();

/** POST { username, password } -> sets the CEO dashboard cookie. Slows down repeated wrong guesses. */
export async function POST(req: Request) {
  if (!ceoLoginConfigured()) return NextResponse.json({ error: "Set CEO_USERNAME and CEO_PASSWORD in Vercel, then redeploy." }, { status: 503 });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "?";
  const t = tries.get(ip);
  if (t && t.n >= 5 && Date.now() - t.t < 10 * 60_000) return NextResponse.json({ error: "Too many tries. Wait 10 minutes." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const account = findCeoAccount(String(b.username ?? ""), String(b.password ?? ""));
  if (!account) {
    tries.set(ip, { n: (t && Date.now() - t.t < 10 * 60_000 ? t.n : 0) + 1, t: Date.now() });
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Wrong username or password" }, { status: 401 });
  }
  tries.delete(ip);
  const { value, maxAge } = await makeCeoToken(account);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CEO_COOKIE, value, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge });
  return res;
}
