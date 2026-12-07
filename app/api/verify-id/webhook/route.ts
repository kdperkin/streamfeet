import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Veriff decision webhook → https://YOUR-SITE/api/verify-id/webhook (signed with your shared secret). */
export async function POST(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("x-hmac-signature") ?? "";
  const expect = createHmac("sha256", process.env.VERIFF_SHARED_SECRET ?? "").update(raw).digest("hex");
  if (sig.length !== expect.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expect)))
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  const v = JSON.parse(raw).verification ?? {};
  const userId = v.vendorData;
  // Must be an approved ID AND 18+ by the date of birth on the document
  const dob = v.person?.dateOfBirth ? new Date(v.person.dateOfBirth) : null;
  const adult = new Date(); adult.setFullYear(adult.getFullYear() - 18);
  const ok = v.status === "approved" && dob && dob <= adult;
  await supabaseAdmin().from("profiles").update({ id_verification_status: ok ? "verified" : "rejected" }).eq("id", userId);
  return NextResponse.json({ ok: true });
}
