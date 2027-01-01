import { adminAccess } from "@/lib/admin-access";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";
import AdminActions from "@/components/AdminActions";
import AdminGate from "@/components/AdminGate";
import PayoutActions from "@/components/PayoutActions";
import { isEmail, payoutLabel } from "@/lib/payout-methods";
import { paypalPayoutsEnabled } from "@/lib/paypal-payouts";
import CeoSignOut from "@/components/CeoSignOut";
import CeoViewButton from "@/components/CeoViewButton";
import IdReview from "@/components/IdReview";
import Link from "next/link";
import { fmtDate, listConsents } from "@/lib/consent-records";
import { supabaseAdmin } from "@/lib/supabase/server";
import { closeDeadLives } from "@/lib/dead-lives";
import { platformEarnings, type PlatformEarnings } from "@/lib/platform-earnings";
import { serverKeyWorks } from "@/lib/setup";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

/** CEO dashboard: setup check, stats, live checks, ID checks, photo review, reports, payouts, agreements. */
export default async function Admin() {
  let reports: any[] = [], pending: any[] = [], payouts: any[] = [], ids: any[] = [], lives: any[] = [];
  let stats = { users: 0, models: 0, verified: 0, live: 0, sales30: 0 };
  let keyOk = true, shortCrypto: any[] = [];
  let share: PlatformEarnings | null = null;
  const canSend = isDemo || paypalPayoutsEnabled();
  if (isDemo) {
    reports = [{ id: "r1", target_type: "photo", reason: "stolen_content", details: "This is my photo from IG", created_at: new Date().toISOString() }];
    pending = [{ id: "p9", caption: "New set", price_cents: 1200, profiles: { handle: "rosiesoles" } }];
    ids = [{ id: "v1", handle: "newmodel22", created_at: new Date().toISOString() }];
    payouts = [{ id: "po1", amount_cents: 42480, method: "paypal", status: "requested", destination: "rosie@example.com", created_at: new Date().toISOString(), profiles: { handle: "rosiesoles" } }];
    lives = [{ id: "s1", title: "Sunday soles", started_at: new Date(Date.now() - 25 * 60000).toISOString(), likes_count: 312, gifts_cents: 4500, price_cents: null, profiles: { handle: "rosiesoles" } }];
    share = { spent: 100000, creators: 80000, ours: 20000, ours30: 9000, gifts: 60000, tickets: 25000, photos: 15000 };
    stats = { users: 128, models: 14, verified: 9, live: 1, sales30: 182000 };
  } else {
    if (!(await adminAccess()).ok) return <AdminGate />;
    keyOk = await serverKeyWorks();
    share = await platformEarnings().catch((e) => { console.error("platform earnings", e); return null; });
    await closeDeadLives();
    const sb = supabaseAdmin(); // password-only CEO login has no Supabase user, so use the server key
    reports = (await sb.from("reports").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(100)).data ?? [];
    const shareIds = reports.filter((r) => r.target_type === "share").map((r) => r.target_id);
    if (shareIds.length) {
      const { data: sh } = await sb.from("creator_shares").select("id, note, by:profiles!creator_shares_creator_id_fkey(handle), target:profiles!creator_shares_target_id_fkey(handle)").in("id", shareIds);
      reports = reports.map((r) => { const s: any = sh?.find((x) => x.id === r.target_id); return s ? { ...r, share: `@${s.by?.handle} about @${s.target?.handle}: “${s.note}”` } : r; });
    }
    // ID photos: private bucket, 5-minute signed links
    const db = supabaseAdmin();
    const subs = (await db.from("id_verifications").select("id, created_at, front_path, back_path, selfie_path, profiles!id_verifications_user_id_fkey(handle)")
      .eq("status", "submitted").order("created_at").limit(50)).data ?? [];
    const sign = async (p: string | null) => p ? (await db.storage.from("id-docs").createSignedUrl(p, 300)).data?.signedUrl : undefined;
    ids = await Promise.all(subs.map(async (r: any) => ({ id: r.id, created_at: r.created_at, handle: r.profiles?.handle,
      front: await sign(r.front_path), back: await sign(r.back_path), selfie: await sign(r.selfie_path) })));
    payouts = (await sb.from("payouts").select("*, profiles(handle)").in("status", ["requested", "sending"]).order("created_at").limit(100)).data ?? [];
    shortCrypto = (await sb.from("crypto_topups").select("id, cents, payment_id, profiles(handle)").eq("status", "partially_paid").order("created_at", { ascending: false }).limit(20)).data ?? [];
    const rawPending = (await sb.from("photos").select("*, profiles(handle)").eq("status", "pending_review").order("created_at").limit(100)).data ?? [];
    // Photo review: show the real (private) photo with a 5-minute link so it can be checked before approving
    pending = await Promise.all(rawPending.map(async (p: any) => ({ ...p,
      img: p.storage_path ? (await db.storage.from("photos").createSignedUrl(p.storage_path, 300)).data?.signedUrl : undefined })));
    lives = (await sb.from("streams").select("*, profiles!streams_model_id_fkey(handle)").eq("status", "live").order("started_at", { ascending: false }).limit(50)).data ?? [];
    const count = async (q: any) => (await q).count ?? 0;
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [users, models, verified, sales] = await Promise.all([
      count(db.from("profiles").select("id", { count: "exact", head: true })),
      count(db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "model")),
      count(db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "model").eq("id_verification_status", "verified")),
      db.from("wallet_txns").select("amount_cents").eq("kind", "topup").gte("created_at", since).limit(5000),
    ]);
    stats = { users, models, verified, live: lives.length, sales30: (sales.data ?? []).reduce((a: number, t: any) => a + t.amount_cents, 0) };
  }
  const consents = (await listConsents(5)) ?? [];
  return (
    <div className="page">
      <div className="row"><h1 style={{ margin: 0 }}>CEO dashboard</h1><CeoSignOut /></div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>See the app as</h2>
        <p className="muted">Opens your own fan or creator account. No login needed. Tap ← CEO to come back.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <CeoViewButton view="fan" label="👀 Fan" className="cta" />
          <CeoViewButton view="creator" label="🎥 Creator" className="cta" />
        </div>
      </div>
      {!keyOk && (
        <div className="card" style={{ borderColor: "var(--live)" }}>
          <h2 style={{ margin: 0, color: "var(--live)" }}>Setup problem: server key is wrong</h2>
          <p>Supabase is rejecting <b>SUPABASE_SERVICE_ROLE_KEY</b>. Until it is fixed, sign-ups, ID checks, payouts and payments will not work.
            Copy the <b>secret</b> key from Supabase (Project Settings → API Keys), paste it into Vercel (Settings → Environment Variables), then redeploy.</p>
        </div>
      )}
      <div className="row" style={{ gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <div className="mini"><b>{stats.users}</b><span className="muted">Accounts</span></div>
        <div className="mini"><b>{stats.verified}/{stats.models}</b><span className="muted">Models verified</span></div>
        <div className="mini"><b style={{ color: stats.live ? "var(--live)" : undefined }}>{stats.live}</b><span className="muted">Live now</span></div>
        <div className="mini"><b>{money(stats.sales30)}</b><span className="muted">Top-ups, 30 days</span></div>
      </div>
      <div className="card">
        <div className="muted">Streamfeet's share (20%)</div>
        {share ? <>
          <div style={{ fontSize: 40, fontWeight: 900, margin: "2px 0 8px" }}>{money(share.ours)}</div>
          <div className="row" style={{ gap: 8 }}>
            <div className="mini"><b>{money(share.ours30)}</b><span className="muted">Last 30 days</span></div>
            <div className="mini"><b>{money(share.spent)}</b><span className="muted">Fans spent</span></div>
            <div className="mini"><b>{money(share.creators)}</b><span className="muted">Creators earned</span></div>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>Fans spent: gifts {money(share.gifts)} · live tickets {money(share.tickets)} · photos and videos {money(share.photos)}</p>
        </> : <p className="muted" style={{ marginBottom: 0 }}>Couldn't load the totals. Refresh the page to try again.</p>}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-start", marginBottom: 12 }}>
        <a href="#lives" className="cta ghost" style={{ marginTop: 0 }}>Lives ({lives.length})</a>
        <a href="#ids" className="cta ghost" style={{ marginTop: 0 }}>ID checks ({ids.length})</a>
        <a href="#photos" className="cta ghost" style={{ marginTop: 0 }}>Photos ({pending.length})</a>
        <a href="#payouts" className="cta ghost" style={{ marginTop: 0 }}>Payouts ({payouts.length})</a>
        <a href="#reports" className="cta ghost" style={{ marginTop: 0 }}>Reports ({reports.length})</a>
      </div>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Sign-up links</h2><Link href="/ceo/links" className="cta ghost">Open</Link></div>
        <p className="muted">Make a link to share, and see who joined through it.</p>
      </div>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>My models</h2><Link href="/ceo/models" className="cta ghost">Open</Link></div>
        <p className="muted">Follow every model who signed up: what they still need to do, posts, lives and earnings.</p>
      </div>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Sign-ups</h2><Link href="/ceo/signups" className="cta ghost">View all</Link></div>
        <p className="muted">Every account that has signed up, newest first, with CSV export.</p>
      </div>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Signed creator agreements</h2><Link href="/ceo/consents" className="cta ghost">View all</Link></div>
        <p className="muted">Kept permanently for legal records. Latest signatures:</p>
        {consents.map((c) => (
          <div className="row" key={c.id}><Link href={`/ceo/consents/${c.id}`}>@{c.handle} · {c.signature_name}</Link><span className="muted">{fmtDate(c.signed_at)}</span></div>
        ))}
        {consents.length === 0 && <p className="muted">None yet.</p>}
      </div>
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>AI characters (Manitech)</h2><Link href="/ceo/ai-characters" className="cta ghost">Manage</Link></div>
        <p className="muted">Synthetic promo characters and their IP agreements. Kept separate from creators and creator consent.</p>
      </div>
      <h2 id="lives">Live now ({lives.length})</h2>
      <p className="muted">Check each live. Watch it, and end it right away if it breaks the rules. Ending closes the room for everyone and hides the replay.</p>
      {lives.map((l) => (
        <div className="card" key={l.id}>
          <div className="row"><b>🔴 @{l.profiles?.handle}</b><span className="muted">live {ago(l.started_at)}</span></div>
          <p className="muted" style={{ margin: "4px 0" }}>{l.title || "Untitled"} · {l.likes_count} likes · {money(l.gifts_cents ?? 0)} gifts{l.price_cents ? ` · ${money(l.price_cents)} ticket` : " · free"}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href={`/live/${l.id}`} className="cta" style={{ marginTop: 0 }}>Watch</Link>
            <AdminActions kind="stream" id={l.id} actions={[["end", "End live"]]} />
          </div>
        </div>
      ))}
      {lives.length === 0 && <p className="muted">Nobody is live right now.</p>}
      <h2 id="ids">ID checks to review ({ids.length})</h2>
      {ids.map((v) => <IdReview key={v.id} sub={v} />)}
      <h2 id="reports">Open reports ({reports.length})</h2>
      {reports.map((r) => (
        <div className="card" key={r.id}>
          <div className="row"><b>{r.reason.replace("_", " ")}</b><span className="status">{r.target_type}</span></div>
          {r.share && <p>{r.share}</p>}
          <p className="muted">{r.details || "No details"}</p>
          <AdminActions kind="report" id={r.id} actions={[["action", r.target_type === "share" ? "Take it down" : "Take action"], ["dismiss", "Dismiss"]]} />
        </div>
      ))}
      <h2 id="payouts">Payouts to approve ({payouts.length})</h2>
      <p className="muted">{canSend ? "PayPal: tap Send with PayPal and you're done. Others: send" : "Send"} the money yourself (PayPal, Paxum, bank or wallet app), then tap Mark paid. Return to balance gives it back to the model.</p>
      {payouts.map((p) => (
        <div className="card" key={p.id}>
          <div className="row"><b>@{p.profiles?.handle}</b><b>${(p.amount_cents / 100).toFixed(2)}</b></div>
          <p className="muted">{payoutLabel(p.method)} → {p.method === "paypal" && !isEmail(p.destination) ? `connected account ${p.destination}` : p.destination}{p.status === "sending" ? " · on its way" : ""}</p>
          <PayoutActions id={p.id} method={p.method} status={p.status} canSend={canSend} />
        </div>
      ))}
      {payouts.length === 0 && <p className="muted">No payouts waiting.</p>}
      {shortCrypto.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Crypto sent short ({shortCrypto.length})</h2>
          <p className="muted">These fans sent less than the price, so no coins were added. Look the payment up in NOWPayments to refund it or accept it.</p>
          {shortCrypto.map((t) => <div className="row" key={t.id}><span>@{t.profiles?.handle} · payment {t.payment_id}</span><b>{money(t.cents)}</b></div>)}
        </div>
      )}
      <h2 id="photos">Photos to verify ({pending.length})</h2>
      <p className="muted">Check: feet only, from a verified model, nobody else in frame, nothing stolen or illegal, and hashtags that fit. Tap a photo to open it full size.</p>
      {pending.map((p) => (
        <div className="card" key={p.id}>
          <div className="row"><b>@{p.profiles?.handle}</b><span>${(p.price_cents / 100).toFixed(2)}</span></div>
          {p.img
            ? <a href={p.img} target="_blank" rel="noreferrer"><img src={p.img} alt={`Photo from @${p.profiles?.handle}`} style={{ width: "100%", maxHeight: 420, objectFit: "contain", borderRadius: 12, background: "#0e0e12", margin: "8px 0" }} /></a>
            : <p className="muted">Photo file not found.</p>}
          <p className="muted">{p.caption}</p>
          <AdminActions kind="photo" id={p.id} actions={[["approve", "Approve"], ["reject", "Reject"]]} />
        </div>
      ))}
      {pending.length === 0 && <p className="muted">No photos waiting.</p>}
    </div>
  );
}
