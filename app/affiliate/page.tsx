import { affiliatePermissions } from "@/lib/affiliate-access";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { isDemo } from "@/lib/config";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import Portal from "./Portal";

export const dynamic = "force-dynamic";

async function session() {
  if (isDemo) return null;
  const sb = await supabaseServer();
  const { data: { user }, error } = await sb.auth.getUser();
  if (error && error.name !== "AuthSessionMissingError") throw error;
  if (!user) return null;
  const db = supabaseAdmin();
  const member = await db.from("affiliate_members").select("owner_id")
    .eq("owner_id", user.id).eq("enabled", true).maybeSingle();
  const profile = await db.from("profiles").select("is_banned,role")
    .eq("id", user.id).maybeSingle();
  if (member.error || profile.error) throw new Error("Unavailable");
  if (!member.data || !profile.data || profile.data.is_banned || profile.data.role === "admin") return null;
  return { db, id: user.id };
}

async function manage(form: FormData) {
  "use server";
  const auth = await session().catch(() => null);
  if (!auth) redirect("/affiliate?notice=denied");
  const { db, id } = auth;
  const action = form.get("action");
  const code = String(form.get("code") ?? "").trim().toLowerCase()
    || (action === "create" ? randomUUID().replaceAll("-", "").slice(0, 16) : "");
  if (!/^[a-z0-9][a-z0-9_-]{2,39}$/.test(code)) redirect("/affiliate?notice=invalid");
  if (action === "create") {
    const { error } = await db.from("affiliate_links").insert({ owner_id: id, code });
    if (error?.code === "23505") redirect("/affiliate?notice=taken");
    if (error) redirect("/affiliate?notice=failed");
  } else if (action === "pause" || action === "resume") {
    const { error } = await db.from("affiliate_links").update({ active: action === "resume" })
      .eq("owner_id", id).eq("code", code).select("code").single();
    if (error) redirect("/affiliate?notice=failed");
  } else redirect("/affiliate?notice=invalid");
  redirect("/affiliate?notice=saved");
}

export default async function Affiliate({ searchParams }: {
  searchParams: Promise<{ notice?: string }>
}) {
  if (isDemo) return <main className="page">Affiliate accounts require a configured database.</main>;
  const auth = await session().catch(() => undefined);
  if (auth === null) return <main className="page"><h1>Affiliate access</h1>
    <p>Use your approved affiliate account.</p><a className="cta" href="/login?next=/affiliate">Sign in</a></main>;
  const result = auth && await auth.db.rpc("affiliate_overview", { member: auth.id });
  if (!result || result.error) return <main className="page"><h1>Referral data unavailable</h1>
    <a href="/affiliate">Try again</a> · <a href="/login?next=/affiliate">Sign in</a></main>;
  const access = await affiliatePermissions().catch(() => null);
  return <Portal fan={!!access?.fan} review={!!access?.review} links={result.data ?? []} manage={manage} notice={(await searchParams).notice} />;
}
