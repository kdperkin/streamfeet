import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { config, isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Model government-ID + selfie check via Veriff (works with adult platforms; Persona or Yoti are alternatives).
 * Docs: https://devdocs.veriff.com  — confirm field names against the current docs when you get keys.
 */
export async function POST() {
  if (isDemo || !process.env.VERIFF_API_KEY) return NextResponse.json({ demo: true });
  const me = await getMe();
  if (!me || me.role !== "model") return NextResponse.json({ error: "Models only" }, { status: 403 });
  const r = await fetch("https://stationapi.veriff.com/v1/sessions", {
    method: "POST",
    headers: { "content-type": "application/json", "X-AUTH-CLIENT": process.env.VERIFF_API_KEY },
    body: JSON.stringify({ verification: { callback: `${config.siteUrl}/onboarding?id=submitted`, vendorData: me.id } }),
  });
  const j = await r.json();
  if (!j.verification?.url) return NextResponse.json({ error: "Couldn't start ID check" }, { status: 502 });
  await supabaseAdmin().from("profiles").update({ id_verification_status: "pending", id_verification_ref: j.verification.id }).eq("id", me.id);
  return NextResponse.json({ url: j.verification.url });
}
