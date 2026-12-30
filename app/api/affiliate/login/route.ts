import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/auth";

export async function POST(req: Request) {
  const fail = (status = 401) => NextResponse.json({ok:false},{status});
  if (req.headers.get("origin") !== new URL(req.url).origin ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(403);
  const body = await req.json().catch(() => null);
  if (typeof body?.username !== "string" || body.username.toUpperCase() !== "CFO" ||
      typeof body.password !== "string" || !body.password || body.password.length > 72) return fail();
  const id = process.env.AFFILIATE_CFO_USER_ID;
  if (isDemo || !id) return fail(503);
  try {
    const db = supabaseAdmin();
    const {data: member} = await db.from("affiliate_members").select("owner_id")
      .eq("owner_id", id).eq("enabled",true).maybeSingle();
    if (!member) return fail();
    const {data: profile} = await db.from("profiles").select("id")
      .eq("id",id).eq("role","buyer").eq("is_banned",false).maybeSingle();
    if (!profile) return fail();
    const {data:{user}} = await db.auth.admin.getUserById(id);
    if (!user?.email || !user.email_confirmed_at || isAdminEmail(user.email)) return fail();
    const sb = await supabaseServer();
    const {data,error} = await sb.auth.signInWithPassword({email:user.email,password:body.password});
    if (error) return fail();
    if (data.user?.id !== id) {
      await sb.auth.signOut({scope:"local"});
      return fail();
    }
    return NextResponse.json({ok:true});
  } catch { return fail(503); }
}
