import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { afterLogin } from "@/lib/safe-next";
import { supabaseServer } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["signup", "email", "magiclink", "recovery", "invite", "email_change"];

/** Uses the one-time token from the email (works in any browser, unlike the code flow), then signs the person in. */
export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  const form = await req.formData();
  const token_hash = String(form.get("token_hash") ?? "");
  const t = String(form.get("type") ?? "email") as EmailOtpType;
  const type = TYPES.includes(t) ? t : "email";
  const next = String(form.get("next") ?? "");
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), 303);

  const sb = await supabaseServer();
  const { data, error } = await sb.auth.verifyOtp({ token_hash, type });
  if (error || !data.user) return go("/login?notice=link-expired");
  if (type === "recovery") return go("/settings/password");
  // Only same-site paths
  if (next.startsWith("/") && !next.startsWith("//")) return go(next);
  const { data: p } = await sb.from("profiles").select("id").eq("id", data.user.id).maybeSingle();
  return go(afterLogin(!!p, null));
}
