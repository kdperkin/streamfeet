import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";
import { isBadKeyError } from "@/lib/setup";

/**
 * Sign-up without the confirmation email (CEO's call, 2026-12-16: emails were blocking sign-ups).
 * Creates the account already confirmed; the browser then logs in with the same password.
 * To bring the email step back, set SIGNUP_EMAIL_CONFIRM=on in Vercel (the login page then uses Supabase's normal sign-up).
 */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ error: "Demo mode: accounts are off" }, { status: 400 });
  if (process.env.SIGNUP_EMAIL_CONFIRM === "on") return NextResponse.json({ useEmail: true });
  const b = await req.json().catch(() => ({}));
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });
  if (password.length < 8 || password.length > 72) return NextResponse.json({ error: "Password must be 8 to 72 characters" }, { status: 400 });

  const referral = typeof b.referral === "string" && /^[a-z0-9][a-z0-9_-]{2,39}$/.test(b.referral) ? b.referral : null;
  const { error } = await supabaseAdmin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: referral ? { sf_ref: referral } : {} });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return NextResponse.json({ error: "exists" }, { status: 409 });
    console.error("signup failed", error.message);
    // Server key wrong or missing in Vercel: fall back to Supabase's normal browser sign-up so people can still join.
    if (isBadKeyError(error.message)) return NextResponse.json({ useEmail: true, fallback: true });
    return NextResponse.json({ error: "Couldn't create your account. Try again in a minute." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
