import Link from "next/link";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

type Earn = { pending_cents: number; available_cents: number; in_payout_cents: number; paid_cents: number };
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const previewBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/previews`;
const PHOTO_STATUS: Record<string, string> = { pending_review: "Waiting for review", approved: "Live", rejected: "Rejected", removed: "Removed" };
const ID_STATUS: Record<string, string> = { none: "Not started", pending: "Being reviewed", verified: "Verified ✓", rejected: "Rejected, try again" };

/**
 * Player dashboard: one page for every signed-in person.
 * Fans see their wallet, unlocked photos and live tickets. Models also see earnings, setup steps, photos and lives.
 */
export default async function Dashboard() {
  const me = await getMe();
  if (!me) return (
    <div className="page"><h1>My dashboard</h1><p className="muted">Log in to see your dashboard.</p>
      <Link href="/login?next=/dashboard" className="cta">Log in</Link></div>
  );

  let balance = 0, unlocked: any[] = [], tickets: any[] = [], txns: any[] = [];
  let earn: Earn | null = null, photos: any[] = [], lives: any[] = [], profile: any = {};
  if (isDemo) {
    balance = 2500;
    earn = { pending_cents: 3200, available_cents: 4480, in_payout_cents: 0, paid_cents: 12000 };
    photos = [{ id: "p1", caption: "Beach day", status: "approved", price_cents: 800, created_at: new Date().toISOString() },
      { id: "p2", caption: "New set", status: "pending_review", price_cents: 1200, created_at: new Date().toISOString() }];
    lives = [{ id: "s1", title: "Sunday soles", status: "ready", started_at: new Date().toISOString(), likes_count: 312, gifts_cents: 4500 }];
    profile = { id_verification_status: "verified", content_consent_at: new Date().toISOString(), payout_method: "paxum" };
  } else {
    const sb = await supabaseServer();
    const [w, p, pur, tix, tx] = await Promise.all([
      sb.from("wallets").select("balance_cents").eq("user_id", me.id).maybeSingle(),
      sb.from("profiles").select("id_verification_status, content_consent_at, payout_method, is_banned").eq("id", me.id).maybeSingle(),
      sb.from("purchases").select("created_at, amount_cents, photos(id, caption, preview_path, profiles(handle))").eq("buyer_id", me.id).order("created_at", { ascending: false }).limit(12),
      sb.from("stream_tickets").select("created_at, amount_cents, streams(id, title, status, profiles(handle))").eq("user_id", me.id).order("created_at", { ascending: false }).limit(10),
      sb.from("wallet_txns").select("kind, amount_cents, note, created_at").eq("user_id", me.id).order("created_at", { ascending: false }).limit(5),
    ]);
    balance = w.data?.balance_cents ?? 0;
    profile = p.data ?? {};
    unlocked = pur.data ?? [];
    tickets = tix.data ?? [];
    txns = tx.data ?? [];
    if (me.role === "model" || me.role === "admin") {
      const [e, ph, lv] = await Promise.all([
        sb.rpc("model_balance"),
        sb.from("photos").select("id, caption, status, price_cents, preview_path, created_at").eq("model_id", me.id).order("created_at", { ascending: false }).limit(30),
        sb.from("streams").select("id, title, status, started_at, likes_count, gifts_cents").eq("model_id", me.id).order("started_at", { ascending: false }).limit(10),
      ]);
      earn = (Array.isArray(e.data) ? e.data[0] : e.data) ?? null;
      photos = ph.data ?? [];
      lives = lv.data ?? [];
    }
  }
  const isModel = me.role === "model" || (me.role === "admin" && photos.length > 0);
  const count = (s: string) => photos.filter((p) => p.status === s).length;
  const steps = [
    { done: profile.id_verification_status === "verified", label: `ID check: ${ID_STATUS[profile.id_verification_status ?? "none"] ?? "Not started"}`, href: "/verify" },
    { done: !!profile.content_consent_at, label: profile.content_consent_at ? "Creator agreement signed" : "Sign the creator agreement", href: "/onboarding" },
    { done: !!profile.payout_method, label: profile.payout_method ? "Payout method added" : "Add how you get paid", href: "/onboarding" },
  ];

  return (
    <div className="page">
      <div className="row"><h1 style={{ margin: 0 }}>My dashboard</h1><Link href={`/u/${me.handle}`} className="muted">@{me.handle}</Link></div>
      {me.role === "admin" && <Link href="/admin" className="cta full" style={{ marginBottom: 12 }}>Open CEO dashboard</Link>}
      {profile.is_banned && <div className="card" style={{ borderColor: "var(--live)" }}><b>Your account is suspended.</b> <span className="muted">Contact support if you think this is a mistake.</span></div>}

      <div className="row" style={{ gap: 8, marginBottom: 12 }}>
        <div className="mini"><b>{money(balance)}</b><span className="muted">Wallet</span></div>
        {earn && <div className="mini"><b>{money(Number(earn.available_cents))}</b><span className="muted">Ready to withdraw</span></div>}
        {earn && <div className="mini"><b>{money(Number(earn.pending_cents))}</b><span className="muted">On hold (7 days)</span></div>}
        {!earn && <div className="mini"><b>{unlocked.length}</b><span className="muted">Photos unlocked</span></div>}
      </div>

      {isModel && (
        <>
          {!me.canPublish && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Finish setup to post and go live</h2>
              {steps.map((s) => (
                <Link key={s.label} href={s.href} className="list-btn">{s.done ? "✅" : "⬜️"} {s.label}</Link>
              ))}
            </div>
          )}
          <div className="row" style={{ gap: 8, marginBottom: 12 }}>
            <Link href="/live/go" className="cta full" style={{ marginTop: 0 }}>🔴 Go live</Link>
            <Link href="/upload" className="cta ghost full" style={{ marginTop: 0 }}>+ Upload photo</Link>
          </div>
          <div className="card">
            <div className="row"><h2 style={{ margin: 0 }}>My earnings</h2><Link href="/wallet" className="cta ghost" style={{ marginTop: 0 }}>Cash out</Link></div>
            {earn && (
              <div className="row" style={{ gap: 8, marginTop: 10 }}>
                <div className="mini"><b>{money(Number(earn.in_payout_cents))}</b><span className="muted">Being sent</span></div>
                <div className="mini"><b>{money(Number(earn.paid_cents))}</b><span className="muted">Paid out</span></div>
              </div>
            )}
          </div>
          <div className="card">
            <div className="row"><h2 style={{ margin: 0 }}>My photos ({photos.length})</h2><Link href="/settings" className="muted">Manage</Link></div>
            <p className="muted">{count("approved")} live · {count("pending_review")} waiting for review · {count("rejected")} rejected</p>
            {photos.slice(0, 8).map((p) => (
              <div className="row" key={p.id}><span>{p.caption || "Untitled"} · {money(p.price_cents)}</span>
                <span className={`status ${p.status === "approved" ? "ok" : ""}`}>{PHOTO_STATUS[p.status] ?? p.status}</span></div>
            ))}
          </div>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>My lives</h2>
            <p className="muted">Replays stay on your profile for 7 days, then delete themselves.</p>
            {lives.map((l) => (
              <Link key={l.id} href={`/live/${l.id}`} className="row" style={{ padding: "6px 0" }}>
                <span>{l.status === "live" ? "🔴 " : ""}{l.title || "Untitled"} · {day(l.started_at)}</span>
                <span className="muted">{l.likes_count} likes · {money(l.gifts_cents ?? 0)}</span>
              </Link>
            ))}
            {lives.length === 0 && <p className="muted">No lives yet.</p>}
          </div>
        </>
      )}

      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Unlocked photos</h2><Link href="/" className="muted">Browse</Link></div>
        {unlocked.length === 0 && <p className="muted">Photos you unlock show up here.</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginTop: 8 }}>
          {unlocked.map((u, i) => u.photos && (
            <Link key={i} href={`/u/${u.photos.profiles?.handle ?? ""}`} title={u.photos.caption}
              style={{ aspectRatio: "3/4", borderRadius: 10, background: `#0e0e12 center/cover url(${u.photos.preview_path ? `${previewBase()}/${u.photos.preview_path}` : ""})` }} />
          ))}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Live tickets</h2>
        {tickets.length === 0 && <p className="muted">Paid lives you join show up here. Replays last 7 days.</p>}
        {tickets.map((t, i) => t.streams && (
          <Link key={i} href={`/live/${t.streams.id}`} className="row" style={{ padding: "6px 0" }}>
            <span>@{t.streams.profiles?.handle} · {t.streams.title || "Live"}</span><span className="muted">{day(t.created_at)}</span>
          </Link>
        ))}
      </div>

      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Wallet activity</h2><Link href="/wallet" className="cta ghost" style={{ marginTop: 0 }}>Add funds</Link></div>
        {txns.length === 0 && <p className="muted">No activity yet.</p>}
        {txns.map((t, i) => (
          <div className="row" key={i}><span>{t.note || t.kind}</span>
            <span style={{ color: t.amount_cents > 0 ? "var(--ok)" : undefined }}>{t.amount_cents > 0 ? "+" : ""}{money(t.amount_cents)}</span></div>
        ))}
      </div>
    </div>
  );
}
