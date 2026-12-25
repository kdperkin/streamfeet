import { cookies } from "next/headers";
import { getMe } from "./auth";
import { isDemo } from "./config";
import { CEO_ACTOR_ID, CEO_COOKIE, verifyCeoToken } from "./ceo-session";

/**
 * Who may use the CEO dashboard and /api/admin: the CEO username/password login, or an admin account.
 * Callers then use the server key (supabaseAdmin), since a password-only login has no Supabase user.
 */
export async function adminAccess(): Promise<{ ok: boolean; actorId: string }> {
  if (isDemo) return { ok: true, actorId: CEO_ACTOR_ID };
  const store = await cookies();
  if (await verifyCeoToken(store.get(CEO_COOKIE)?.value)) {
    const me = await getMe().catch(() => null);
    return { ok: true, actorId: me?.id ?? CEO_ACTOR_ID };
  }
  const me = await getMe();
  return me?.role === "admin" ? { ok: true, actorId: me.id } : { ok: false, actorId: "" };
}
