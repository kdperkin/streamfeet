import { isDemo } from "./config";
import { supabaseServer } from "./supabase/server";

export type Me = { id: string; handle: string; role: "buyer" | "model" | "admin"; canPublish: boolean } | null;

export async function getMe(): Promise<Me> {
  if (isDemo) return { id: "m1", handle: "rosiesoles", role: "model", canPublish: true };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data: p } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!p) return null;
  const canPublish = p.role === "model" && !p.is_banned && p.id_verification_status === "verified" && !!p.content_consent_at;
  return { id: p.id, handle: p.handle, role: p.role, canPublish };
}
