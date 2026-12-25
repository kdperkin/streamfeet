import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { DEMO_PLAN } from "@/lib/demo-data";
import { supabaseServer } from "@/lib/supabase/server";
import { money, type CreatorPlan } from "@/lib/types";
import LiveAccess from "@/components/LiveAccess";
import StorageMeter from "@/components/StorageMeter";

export const dynamic = "force-dynamic";

type Earn = { pending_cents: number; available_cents: number; in_payout_cents: number; paid_cents: number };
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const PHOTO_STATUS: Record<string, string> = { pending_review: "In review", approved: "Live", rejected: "Rejected", removed: "Removed" };
const ID_STATUS: Record<string, string> = { none: "Not started", pending: "Being reviewed", verified: "Verified ✓", rejected: "Rejected, try again" };
const METHOD: Record<string, string> = { paxum: "Paxum", ach: "US bank (ACH)", bank_wire: "Bank wire", crypto_usdc: "USDC wallet" };
const SOURCE: Record<string, string> = { photo: "Photo sales", gift: "Live gifts", ticket: "Live tickets", chargeback: "Chargebacks" };

/** Creator studio: money first, then what to do next. Fans get the separate fan dashboard at /dashboard. */
export default async function CreatorDashboard() {
  const me = await getMe();
  if (!me) redirect("/login?next=/creator");
  if (me.role === "buyer") redirect("/dashboard");

  let earn: Earn = { pending_cents: 0, available_cents: 0, in_payout_cents: 0, paid_cents: 0 };
  let plan: CreatorPlan | null = null;
  let rows: any[] = [], photos: any[] = [], lives: any[] = [], profile: any = {};
  if (isDemo) {
    plan = DEMO_PLAN;
    earn = { pending_cents: 3200, available_cents: 4480, in_payout_cents: 0, paid_cents: 12000 };
    rows = [{ source: "photo", amount_cents: 640, created_at: new Date().toISOString() }, { source: "gift", amount_cents: 400, created_at: new Date().toISOString() }];
    photos = [{ id: "p1", caption: "Beach day", status: "approved", price_cents: 800 }, { id: "p2", caption: "New set", status: "pending_review", price_cents: 1200 }];
    lives = [{ id: "s1", title: "Sunday soles", status: "ready", started_at: new Date().toISOString(), likes_count: 312, gifts_cents: 4500, access: "paid", price_cents: 500 },
      { id: "s2", title: "Pedicure day", status: "ready", started_at: new Date(Date.now() - 86400000).toISOString(), likes_count: 120, gifts_cents: 1200, access: "free", price_cents: null }];
    profile = { id_verification_status: "verified", content_consent_at: new Date().toISOString(), payout_method: "paxum" };
  } else {
    const sb = await supabaseServer();
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [e, r, ph, lv, p, pl, pay] = await Promise.all([
      sb.rpc("model_balance"),
      sb.from("earnings").select("source, amount_cents, created_at").eq("model_id", me.id).gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
      sb.from("photos").select("id, caption, status, price_cents").eq("model_id", me.id).order("created_at", { ascending: false }).limit(30),
      sb.from("streams").select("id, title, status, started_at, likes_count, gifts_cents, access, price_cents").eq("model_id", me.id).in("status", ["live", "processing", "ready"]).order("started_at", { ascending: false }).limit(3),
      sb.from("profiles").select("id_verification_status, content_consent_at").eq("id", me.id).maybeSingle(),
      sb.rpc("my_creator_plan"),
      sb.rpc("my_payout").maybeSingle<{ payout_method: string | null }>(),
    ]);
    plan = pl.data ?? null;
    earn = (Array.isArray(e.data) ? e.data[0] : e.data) ?? earn;
    rows = r.data ?? []; photos = ph.data ?? []; lives = lv.data ?? []; profile = { ...p.data, payout_method: pay.data?.payout_method };
  }
  const n = (v: unknown) => Number(v ?? 0);
  const total30 = rows.reduce((a, x) => a + x.amount_cents, 0);
  const week = rows.filter((x) => +new Date(x.created_at) > Date.now() - 7 * 86400000).reduce((a, x) => a + x.amount_cents, 0);
  const bySource = Object.entries(rows.reduce((m: Record<string, number>, x) => ({ ...m, [x.source]: (m[x.source] ?? 0) + x.amount_cents }), {}));
  const sales = rows.filter((x) => x.source === "photo").length;
  const count = (s: string) => photos.filter((p) => p.status === s).length;
  const steps = [
    { done: profile.id_verification_status === "verified", label: `ID check: ${ID_STATUS[profile.id_verification_status ?? "none"] ?? "Not started"}`, href: "/verify" },
    { done: !!profile.content_consent_at, label: profile.content_consent_at ? "Creator agreement signed" : "Sign the creator agreement", href: "/onboarding" },
    { done: !!profile.payout_method, label: profile.payout_method ? "Payout method added" : "Add how you get paid", href: "/settings/payouts" },
  ];

  return (
    <div className="page">
      <div className="row"><h1 style={{ margin: 0 }}>Creator studio</h1><Link href={`/u/${me.handle}`} className="muted">@{me.handle}</Link></div>

      <div className="card" style={{ background: "linear-gradient(135deg, rgba(209,6,127,.35), rgba(123,47,247,.35))" }}>
        <div className="muted">Ready to withdraw</div>
        <div style={{ fontSize: 40, fontWeight: 900, margin: "2px 0 8px" }}>{money(n(earn.available_cents))}</div>
        <div className="row" style={{ gap: 8 }}>
          <div className="mini"><b>{money(n(earn.pending_cents))}</b><span className="muted">On hold (7 days)</span></div>
          <div className="mini"><b>{money(n(earn.in_payout_cents))}</b><span className="muted">Being sent</span></div>
          <div className="mini"><b>{money(n(earn.paid_cents))}</b><span className="muted">Paid out</span></div>
        </div>
        <Link href="/wallet" className="cta full">Withdraw</Link>
        <p className="muted" style={{ marginBottom: 0 }}>
          {profile.payout_method ? `Paid to ${METHOD[profile.payout_method] ?? profile.payout_method}. ` : "Add a payout method to withdraw. "}
          Paxum, US bank (ACH), bank wire or USDC · $20 minimum · <Link href="/settings/payouts" style={{ textDecoration: "underline" }}>Change</Link>
        </p>
      </div>

      {!me.canPublish && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Finish setup to post and go live</h2>
          {steps.map((s) => <Link key={s.label} href={s.href} className="list-btn">{s.done ? "✅" : "⬜️"} {s.label}</Link>)}
        </div>
      )}

      <div className="row" style={{ gap: 8, marginBottom: 12 }}>
        <Link href="/live/go" className="cta full" style={{ marginTop: 0, background: "var(--live)" }}>🔴 Go live</Link>
        <Link href="/upload" className="cta ghost full" style={{ marginTop: 0 }}>📸 Post photo / video</Link>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Your numbers</h2>
        <div className="row" style={{ gap: 8 }}>
          <div className="mini"><b>{money(week)}</b><span className="muted">Earned this week</span></div>
          <div className="mini"><b>{money(total30)}</b><span className="muted">Last 30 days</span></div>
          <div className="mini"><b>{sales}</b><span className="muted">Photo sales (30d)</span></div>
        </div>
        {bySource.map(([s, c]) => <div className="row" key={s} style={{ marginTop: 8 }}><span>{SOURCE[s] ?? s}</span><b>{money(c as number)}</b></div>)}
        {bySource.length === 0 && <p className="muted">No earnings in the last 30 days yet. Post photos and go live to start earning. You keep 80%.</p>}
      </div>

      {plan && (
        <div className="card">
          <div className="row"><h2 style={{ margin: 0 }}>{plan.pro ? "Creator Pro" : "Free plan"}</h2>
            <Link href="/creator-pro" className="muted">{plan.pro ? "Manage" : "See Creator Pro"}</Link></div>
          <StorageMeter plan={plan} />
          {!plan.pro && <Link href="/creator-pro" className="cta full">Get more storage</Link>}
        </div>
      )}

      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>My photos</h2><Link href="/settings/posts" className="muted">Manage</Link></div>
        <p className="muted">{count("approved")} live · {count("pending_review")} in review · {count("rejected")} rejected</p>
        {photos.slice(0, 8).map((p) => (
          <div className="row" key={p.id}><span>{p.caption || "Untitled"} · {money(p.price_cents)}</span>
            <span className={`status ${p.status === "approved" ? "ok" : ""}`}>{PHOTO_STATUS[p.status] ?? p.status}</span></div>
        ))}
        {photos.length === 0 && <p className="muted">No photos yet.</p>}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>My 3 most recent lives</h2>
        <p className="muted">Your 3 newest lives stay on your profile. Make each one free, or lock it and set a price.</p>
        {lives.map((l) => (
          <div key={l.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
            <div className="row">
              <span>{l.status === "live" ? "🔴 " : ""}{l.title || "Untitled"} · {day(l.started_at)}</span>
              <span className="muted">{l.likes_count} likes · {money(l.gifts_cents ?? 0)}</span>
            </div>
            <LiveAccess id={l.id} access={l.access ?? "free"} priceCents={l.price_cents} />
          </div>
        ))}
        {lives.length === 0 && <p className="muted">No lives yet.</p>}
      </div>
      {me.role === "admin" && <Link href="/dashboard" className="muted">Open fan dashboard</Link>}
    </div>
  );
}
