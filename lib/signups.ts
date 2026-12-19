import { adminAccess } from "@/lib/admin-access";
import { isDemo } from "./config";
import { getMe, isAdminEmail } from "./auth";
import { supabaseAdmin, supabaseServer } from "./supabase/server";

export type Signup = {
  id: string; email: string; signed_up_at: string; email_confirmed: boolean; last_sign_in_at: string | null;
  onboarded: boolean; handle: string | null; display_name: string | null; role: string | null;
  id_status: string | null; consent_signed: boolean; banned: boolean;
};

/** True when the current visitor may see sign-up records (admin role, or an ADMIN_EMAILS address). */
export async function canSeeSignups(): Promise<boolean> {
  if (isDemo) return true;
  if ((await adminAccess()).ok) return true;
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  return !!user?.email_confirmed_at && isAdminEmail(user.email);
}

/** Every account in Supabase Auth, joined with its profile. Returns null if the visitor isn't an admin. */
export async function listSignups(): Promise<Signup[] | null> {
  if (!(await canSeeSignups())) return null;
  if (isDemo) return [];
  const db = supabaseAdmin();
  const users: any[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Could not read sign-ups: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const profiles = new Map<string, any>();
  const ids = users.map((u) => u.id);
  for (let i = 0; i < ids.length; i += 500) {
    const { data } = await db.from("profiles").select("id, handle, display_name, role, id_verification_status, content_consent_at, is_banned").in("id", ids.slice(i, i + 500));
    (data ?? []).forEach((p) => profiles.set(p.id, p));
  }
  return users.map((u) => {
    const p = profiles.get(u.id);
    return {
      id: u.id, email: u.email ?? "", signed_up_at: u.created_at, email_confirmed: !!u.email_confirmed_at,
      last_sign_in_at: u.last_sign_in_at ?? null, onboarded: !!p, handle: p?.handle ?? null,
      display_name: p?.display_name ?? null, role: p?.role ?? null, id_status: p?.id_verification_status ?? null,
      consent_signed: !!p?.content_consent_at, banned: !!p?.is_banned,
    };
  }).sort((a, b) => b.signed_up_at.localeCompare(a.signed_up_at));
}
