import { NextResponse } from "next/server";
import { CEO_COOKIE } from "@/lib/ceo-session";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CEO_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
