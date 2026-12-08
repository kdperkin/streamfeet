import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { moderateText } from "@/lib/moderation";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * One-step sign-up for fans and models: creates the login (already confirmed, so no verification
 * email is needed) plus the profile and wallet rows. The browser then signs in with the same password.
 */
export async function POST(req: Request) {
  if (isDemo) return NextResponse.json({ error: "Sign-ups are off: the database keys are not set on this site yet." }, { status: 503 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY)
    return NextResponse.json({ error: "Sign-ups are off: SUPABASE_SERVICE_ROLE_KEY is missing on the server." }, { status: 503 });

  const b = await req.json().catch(() => ({}));
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  const handle = String(b.handle ?? "").trim().toLowerCase();
  const role = b.role === "model" ? "model" : "buyer";
  const birthdate = String(b.birthdate ?? "");

  if (!/^\S+@\S+\.\S+$/.test(email)) return bad("Enter a valid email");
  if (password.length < 8) return bad("Password must be at least 8 characters");
  if (!/^[a-z0-9_]{3,24}$/.test(handle)) return bad("Username: 3–24 letters, numbers or _");
  if (!moderateText(handle).allowed) return bad("That username isn't allowed");
  const dob = new Date(birthdate);
  const adult = new Date(); adult.setFullYear(adult.getFullYear() - 18);
  if (!birthdate || isNaN(+dob)) return bad("Enter your date of birth");
  if (dob > adult) return bad("You must be 18 or older");

  const db = supabaseAdmin();
  const { data: taken } = await db.from("profiles").select("id").eq("handle", handle).maybeSingle();
  if (taken) return bad("That username is taken");

  const { data: created, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !created.user) {
    const msg = /already|registered|exists/i.test(error?.message ?? "") ? "That email already has an account. Log in instead." : (error?.message ?? "Could not create account");
    return bad(msg);
  }
  const id = created.user.id;
  const { error: pe } = await db.from("profiles").insert({
    id, handle, display_name: handle, role, birthdate, age_confirmed_at: new Date().toISOString(),
  });
  if (pe) {
    await db.auth.admin.deleteUser(id); // don't leave a login with no profile
    return bad(pe.code === "23505" ? "That username is taken" : pe.message);
  }
  await db.from("wallets").upsert({ user_id: id }, { ignoreDuplicates: true });
  return NextResponse.json({ ok: true, role });
}

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
