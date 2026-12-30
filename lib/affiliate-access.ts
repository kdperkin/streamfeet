import { isDemo } from "@/lib/config";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export async function affiliatePermissions() {
  if (isDemo) return null;
  const { data: { user }, error } = await (await supabaseServer()).auth.getUser();
  if (error || !user) return null;
  const db = supabaseAdmin();
  const { data: a } = await db.from("affiliate_members").select("fan_pass,review_ids")
    .eq("owner_id",user.id).eq("enabled",true).maybeSingle();
  if (!a) return null;
  const { data: p } = await db.from("profiles").select("age_confirmed_at")
    .eq("id",user.id).eq("role","buyer").eq("is_banned",false).maybeSingle();
  return p?.age_confirmed_at ? { id:user.id, fan:a.fan_pass === true, review:a.review_ids === true } : null;
}

export async function fanPass(viewer: string, creator: string) {
  try {
    const a = await affiliatePermissions();
    if (!a?.fan || a.id !== viewer || !creator) return false;
    const db = supabaseAdmin();
    const { data: p } = await db.from("profiles").select("content_consent_at")
      .eq("id",creator).eq("role","model").eq("is_banned",false).eq("id_verification_status","verified").maybeSingle();
    if (!p?.content_consent_at) return false;
    const { data, error } = await db.from("blocks").select("blocker_id")
      .eq("blocker_id",creator).eq("blocked_id",viewer).limit(1);
    return !error && data?.length === 0;
  } catch { return false; }
}
