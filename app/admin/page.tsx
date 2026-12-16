import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";
import AdminActions from "@/components/AdminActions";
import IdReview from "@/components/IdReview";
import Link from "next/link";
import { fmtDate, listConsents } from "@/lib/consent-records";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** CEO dashboard: signed creator agreements, ID checks, reports, withdrawals, photo review. */
export default async function Admin() {
  let reports: any[] = [], pending: any[] = [], payouts: any[] = [], ids: any[] = [];
  if (isDemo) {
    reports = [{ id: "r1", target_type: "photo", reason: "stolen_content", details: "This is my photo from IG", created_at: new Date().toISOString() }];
    pending = [{ id: "p9", caption: "New set", price_cents: 1200, profiles: { handle: "rosiesoles" } }];
    ids = [{ id: "v1", handle: "newmodel22", created_at: new Date().toISOString() }];
    payouts = [{ id: "po1", amount_cents: 42480, method: "paxum", destination: "rosie@example.com", created_at: new Date().toISOString(), profiles: { handle: "rosiesoles" } }];
  } else {
    const me = await getMe();
    if (me?.role !== "admin") return <div className="page"><h1>Admins only</h1></div>;
    const sb = await supabaseServer();
    reports = (await sb.from("reports").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(100)).data ?? [];
    // ID photos: private bucket, 5-minute signed links
    const db = supabaseAdmin();
    const subs = (await db.from("id_verifications").select("id, created_at, front_path, back_path, selfie_path, profiles!id_verifications_user_id_fkey(handle)")
      .eq("status", "submitted").order("created_at").limit(50)).data ?? [];
    const sign = async (p: string | null) => p ? (await db.storage.from("id-docs").createSignedUrl(p, 300)).data?.signedUrl : undefined;
    ids = await Promise.all(subs.map(async (r: any) => ({ id: r.id, created_at: r.created_at, handle: r.profiles?.handle,
      front: await sign(r.front_path), back: await sign(r.back_path), selfie: await sign(r.selfie_path) })));
    payouts = (await sb.from("payouts").select("*, profiles(handle)").eq("status", "requested").order("created_at").limit(100)).data ?? [];
    pending = (await sb.from("photos").select("*, profiles(handle)").eq("status", "pending_review").order("created_at").limit(100)).data ?? [];
  }
  const consents = (await listConsents(5)) ?? [];
  return (
    <div className="page">
      <h1>CEO dashboard</h1>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Sign-ups</h2><Link href="/admin/signups" className="cta ghost">View all</Link></div>
        <p className="muted">Every account that has signed up, newest first, with CSV export.</p>
      </div>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Signed creator agreements</h2><Link href="/admin/consents" className="cta ghost">View all</Link></div>
        <p className="muted">Kept permanently for legal records. Latest signatures:</p>
        {consents.map((c) => (
          <div className="row" key={c.id}><Link href={`/admin/consents/${c.id}`}>@{c.handle} · {c.signature_name}</Link><span className="muted">{fmtDate(c.signed_at)}</span></div>
        ))}
        {consents.length === 0 && <p className="muted">None yet.</p>}
      </div>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>AI characters (Manitech)</h2><Link href="/admin/ai-characters" className="cta ghost">Manage</Link></div>
        <p className="muted">Synthetic promo characters and their IP agreements. Kept separate from creators and creator consent.</p>
      </div>
      <h2>ID checks to review ({ids.length})</h2>
      {ids.map((v) => <IdReview key={v.id} sub={v} />)}
      <h2>Open reports ({reports.length})</h2>
      {reports.map((r) => (
        <div className="card" key={r.id}>
          <div className="row"><b>{r.reason.replace("_", " ")}</b><span className="status">{r.target_type}</span></div>
          <p className="muted">{r.details || "No details"}</p>
          <AdminActions kind="report" id={r.id} actions={[["action", "Take action"], ["dismiss", "Dismiss"]]} />
        </div>
      ))}
      <h2>Withdrawals to send ({payouts.length})</h2>
      <p className="muted">Send the money in Paxum / your bank / your wallet app, then tap Mark paid.</p>
      {payouts.map((p) => (
        <div className="card" key={p.id}>
          <div className="row"><b>@{p.profiles?.handle}</b><b>${(p.amount_cents / 100).toFixed(2)}</b></div>
          <p className="muted">{p.method} → {p.destination}</p>
          <AdminActions kind="payout" id={p.id} actions={[["paid", "Mark paid"], ["reject", "Return to balance"]]} />
        </div>
      ))}
      <h2>Photos to review ({pending.length})</h2>
      {pending.map((p) => (
        <div className="card" key={p.id}>
          <div className="row"><b>@{p.profiles?.handle}</b><span>${(p.price_cents / 100).toFixed(2)}</span></div>
          <p className="muted">{p.caption}</p>
          <AdminActions kind="photo" id={p.id} actions={[["approve", "Approve"], ["reject", "Reject"]]} />
        </div>
      ))}
    </div>
  );
}
