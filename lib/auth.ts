import { isDemo } from "./config";
import { afterLogin } from "./safe-next";
import { supabaseAdmin, supabaseServer } from "./supabase/server";

export type Me = { id: string; handle: string; role: "buyer" | "model" | "admin"; canPublish: boolean } | null;

/** Emails listed in ADMIN_EMAILS (comma separated, server-only env) are made admins automatically. */
export function isAdminEmail(email?: string | null) {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}

export async function getMe(): Promise<Me> {
  if (isDemo) return { id: "m1", handle: "rosiesoles", role: "model", canPublish: true };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data: p } = await sb.from("profiles").select("id, handle, role, is_banned, id_verification_status, content_consent_at").eq("id", user.id).maybeSingle();
  if (!p) return null;
  // Promote the owner's account once, so database rules (is_admin) also treat it as admin.
  if (p.role !== "admin" && isAdminEmail(user.email) && user.email_confirmed_at) {
    const { error } = await supabaseAdmin().from("profiles").update({ role: "admin" }).eq("id", user.id);
    if (!error) p.role = "admin";
  }
  const canPublish = p.role === "model" && !p.is_banned && p.id_verification_status === "verified" && !!p.content_consent_at;
  return { id: p.id, handle: p.handle, role: p.role, canPublish };
}

/** Where to send someone who is already signed in, or null if they aren't. */
export async function signedInDest(next: string | null): Promise<string | null> {
  if (isDemo) return null;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data: p, error } = await sb.from("profiles").select("id").eq("id", user.id).maybeSingle();
  return error ? null : afterLogin(!!p, next);
}
