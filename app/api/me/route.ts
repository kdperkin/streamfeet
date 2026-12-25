import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** Everything the settings page needs about the signed-in user. */
export async function GET() {
  if (isDemo) {
    return NextResponse.json({
      demo: true, email: "rosie@example.com", handle: "rosiesoles", displayName: "Rosie", bio: "Pedicure Sundays, custom requests open",
      avatarUrl: null, role: "model", idStatus: "verified", consented: true, payoutMethod: "paxum", payoutDestination: "rosie@example.com",
      photos: [
        { id: "p1", caption: "Fresh red polish", price_cents: 800, status: "approved", likes_count: 1204 },
        { id: "p5", caption: "Soft soles set (5 pics)", price_cents: 2500, status: "approved", likes_count: 2210 },
        { id: "p9", caption: "New set", price_cents: 1200, status: "pending_review", likes_count: 0 },
      ],
    });
  }
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data: p } = await sb.from("profiles").select("handle, display_name, bio, avatar_url, role, id_verification_status, content_consent_at").eq("id", user.id).maybeSingle();
  if (!p) return NextResponse.json({ needsOnboarding: true, email: user.email });
  const { data: pay } = await sb.rpc("my_payout").maybeSingle<{ payout_method: string | null; payout_destination: string | null; payouts_enabled: boolean }>();
  const { data: photos } = p.role === "model"
    ? await sb.from("photos").select("id, caption, price_cents, status, likes_count").eq("model_id", user.id).neq("status", "removed").order("created_at", { ascending: false })
    : { data: [] };
  return NextResponse.json({
    email: user.email, handle: p.handle, displayName: p.display_name, bio: p.bio, avatarUrl: p.avatar_url, role: p.role,
    idStatus: p.id_verification_status, consented: !!p.content_consent_at,
    payoutMethod: pay?.payouts_enabled ? pay.payout_method : null, payoutDestination: pay?.payout_destination ?? null, photos: photos ?? [],
  });
}
