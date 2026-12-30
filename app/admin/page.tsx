import { adminAccess } from "@/lib/admin-access";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";
import AdminGate from "@/components/AdminGate";
import CeoSignOut from "@/components/CeoSignOut";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin | StreamFeet", robots: { index: false } };

const queues = [
  ["Open reports", "reports", "open", "reports"],
  ["Identity checks", "id_verifications", "submitted", "ids"],
  ["Photo reviews", "photos", "pending_review", "photos"],
  ["Payout requests", "payouts", "requested", "payouts"],
] as const;

async function counts() {
  const db = supabaseAdmin();
  const options = { count: "exact", head: true } as const;
  const results = await Promise.allSettled([
    db.from("profiles").select("id", options),
    db.from("profiles").select("id", options).eq("role", "model"),
    db.from("streams").select("id", options).eq("status", "live"),
    ...queues.map(([, table, status]) =>
      db.from(table).select("id", options).eq("status", status)
    ),
  ]);
  return results.map(r => r.status === "fulfilled" && !r.value.error
    ? r.value.count ?? null : null);
}

export default async function AdminOverview() {
  if (isDemo) return <main className="page"><h1>StreamFeet admin</h1>
    <p>Live administration is disabled in demo mode.</p></main>;
  const access = await adminAccess().catch(() => null);
  if (!access) return <main className="page"><h1>Access check unavailable</h1>
    <a href="/admin">Retry</a> · <a href="/ceo/login">CEO sign-in</a></main>;
  if (!access.ok) return <AdminGate next="/admin" />;

  const values = await counts().catch(() => Array<number | null>(7).fill(null));
  const display = (i: number) => values[i]?.toLocaleString("en-US") ?? "—";
  return <main className="page sf-admin">
    <style>{`
      .sf-admin{color:#faf7ff;padding:28px 16px 120px;max-width:860px;margin:auto}
      .sf-admin header,.sf-admin a{display:flex;align-items:center;justify-content:space-between;gap:10px}
      .sf-admin header b{color:#ff8bca;letter-spacing:1.5px;font-size:13px}
      .sf-admin h1{font-size:30px;letter-spacing:-1px;margin:24px 0 16px}
      .sf-admin h2{font-size:18px;margin:26px 0 10px}
      .sf-admin section{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));background:linear-gradient(120deg,#421832,#241936);border:1px solid #653151;border-radius:18px;padding:18px 4px}
      .sf-admin section>*{text-align:center;color:#edd3e8;font-size:12px;overflow-wrap:anywhere}
      .sf-admin section strong{display:block;color:white;font-size:clamp(19px,5vw,27px);margin-bottom:5px}
      .sf-admin a{background:#19171f;border-radius:12px;padding:15px 14px;color:inherit;text-decoration:none;margin:6px 0;font-size:15px}
      .sf-admin a:hover,.sf-admin a:focus-visible{background:#382538;outline:1px solid #fa8bc7}
      .sf-admin a span{color:#ff9bd4;font-weight:600}
      .sf-admin p{color:#ffd2a6;font-size:14px}
    `}</style>
    <header><b>STREAMFEET</b><CeoSignOut /></header>
    <h1>Admin overview</h1>
    <section aria-label="Platform totals">
      <div><strong>{display(0)}</strong>Accounts</div>
      <div><strong>{display(1)}</strong>Creators</div>
      <a href="/ceo#lives" style={{display:"block",background:"none",padding:0,margin:0,fontSize:12}}>
        <strong>{display(2)}</strong>Live now</a>
    </section>
    {values.includes(null) && <p role="status">A dash means the count is unavailable.</p>}
    <h2>Review queues</h2>
    {queues.map(([label,,,anchor], i) =>
      <a key={anchor} href={"/ceo#" + anchor}>{label}<span>{display(i + 3)}　›</span></a>)}
    <h2>Management</h2>
    {[
      ["Account signups", "/ceo/signups"], ["Creator consents", "/ceo/consents"],
      ["AI characters", "/ceo/ai-characters"], ["Full CEO dashboard", "/ceo"],
      ["Refresh counts", "/admin"],
    ].map(([label, href]) => <a key={href} href={href}>{label}<span>›</span></a>)}
  </main>;
}
