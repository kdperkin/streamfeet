import Link from "next/link";
import { BecomeCreator } from "@/components/CreatorOnly";
import GoLive from "@/components/GoLive";
import { getMe } from "@/lib/auth";
import { isDemo, liveEnabled, recordingEnabled } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function GoLivePage() {
  const me = await getMe();
  if (!me) {
    // Signed in but never finished the profile step: send them there instead of back to login.
    if (!isDemo && (await (await supabaseServer()).auth.getUser()).data.user) redirect("/onboarding");
    redirect("/login?next=/live/go");
  }
  if (me.role === "buyer") return <BecomeCreator />;
  // Real site without LiveKit keys: say so, instead of faking a live with a pretend audience.
  if (!isDemo && !liveEnabled && me.canPublish) {
    return (
      <div className="page" style={{ display: "grid", placeItems: "center", textAlign: "center" }}>
        <div>
          <div style={{ fontSize: 56 }}>📡</div>
          <h1>Live is almost ready</h1>
          <p className="muted">Streaming switches on as soon as the live service is connected. Check back soon.</p>
          <Link href="/" className="cta">Back home</Link>
        </div>
      </div>
    );
  }
  return <GoLive demo={isDemo} recording={isDemo || recordingEnabled} canPublish={me.canPublish} handle={me.handle} />;
}
