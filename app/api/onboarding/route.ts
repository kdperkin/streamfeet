import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { CONSENT_KEYS, CONSENT_VERSION, consentText } from "@/lib/consent";
import { friendlyDbError, toHandle, withSuffix } from "@/lib/handle";
import { moderateText } from "@/lib/moderation";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

/** Creates/updates the signed-in user's profile. Models must also sign the creator consent form. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const isModel = b.role === "model";
  const c = (b.consent ?? {}) as Record<string, unknown>;
  const signature = String(b.signatureName ?? "").trim().replace(/\s+/g, " ");
  if (isModel) {
    // Version first: a page left open from before an update gets "refresh", not "tick the box".
    if (b.consentVersion !== CONSENT_VERSION)
      return NextResponse.json({ error: "The agreement was updated. Refresh the page and sign again." }, { status: 409 });
    if (!CONSENT_KEYS.every((k) => c[k] === true))
      return NextResponse.json({ error: "Tick the box in the creator agreement to continue" }, { status: 400 });
    if (signature.length < 3 || !signature.includes(" "))
      return NextResponse.json({ error: "Type your full legal name (first and last) to sign" }, { status: 400 });
  }
  if (isDemo) return NextResponse.json({ ok: true, demo: true });

  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  const dob = new Date(b.birthdate);
  const adult = new Date(); adult.setFullYear(adult.getFullYear() - 18);
  if (isNaN(+dob) || dob > adult) return NextResponse.json({ error: "You must be 18+" }, { status: 400 });
  if (!moderateText(`${b.displayName ?? ""} ${b.handle ?? ""} ${b.bio ?? ""}`).allowed) return NextResponse.json({ error: "Handle or bio not allowed" }, { status: 400 });

  // People type a name ("Kevo Gravey"); we store it as the display name and make a valid handle from it.
  const typed = String(b.displayName ?? b.handle ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!typed) return NextResponse.json({ error: "Enter a name" }, { status: 400 });
  const base = toHandle(String(b.handle ?? typed));
  const { data: mine } = await sb.from("profiles").select("handle").eq("id", user.id).maybeSingle();
  let handle = mine?.handle ?? base; // keep an existing handle when re-saving
  let error: { code?: string; message?: string } | null = null;
  for (let i = 0; i < 5; i++) {
    const row = {
      handle, display_name: typed,
      bio: b.bio ?? "", role: isModel ? "model" : "buyer",
      birthdate: b.birthdate, age_confirmed_at: new Date().toISOString(),
    };
    // Not upsert: that needs read access to birthdate, which is private (migration 0014)
    ({ error } = mine ? await sb.from("profiles").update(row).eq("id", user.id) : await sb.from("profiles").insert({ id: user.id, ...row }));
    if (error?.code !== "23505" || !/handle/.test(error.message ?? "")) break;
    handle = withSuffix(base); // name taken: try kevo_gravey_4821 and so on
  }
  if (error) {
    console.error("onboarding profile save failed", error);
    return NextResponse.json({ error: friendlyDbError(error) }, { status: 400 });
  }
  const db = supabaseAdmin();
  await db.from("wallets").upsert({ user_id: user.id }, { ignoreDuplicates: true });

  if (isModel) {
    // One signed record per form version. Records are permanent (see migration 0006).
    const { data: existing } = await db.from("creator_consents").select("id")
      .eq("user_id", user.id).eq("form_version", CONSENT_VERSION).limit(1).maybeSingle();
    if (!existing) {
      const text = consentText();
      const { error: e } = await db.from("creator_consents").insert({
        user_id: user.id, handle, signature_name: signature,
        form_version: CONSENT_VERSION, form_text: text,
        form_sha256: createHash("sha256").update(text).digest("hex"),
        checkboxes: Object.fromEntries(CONSENT_KEYS.map((k) => [k, c[k] === true])),
        all_accepted: true,
        ip_address: (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip"),
        user_agent: req.headers.get("user-agent"),
      });
      if (e) { console.error("consent save failed", e); return NextResponse.json({ error: "Couldn't save your signed agreement. Please try again." }, { status: 500 }); }
      await db.from("profiles").update({ content_consent_at: new Date().toISOString(), consent_version: CONSENT_VERSION }).eq("id", user.id);
    }
  }
  return NextResponse.json({ ok: true, handle });
}
