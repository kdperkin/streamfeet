import Link from "next/link";
import { isDemo } from "@/lib/config";
import { fmtDate } from "@/lib/consent-records";
import { listSignups, type Signup } from "@/lib/signups";

export const dynamic = "force-dynamic";

const stage = (s: Signup) =>
  !s.email_confirmed ? "Email not confirmed" :
  !s.onboarded ? "No profile yet" :
  s.role === "model" ? (s.id_status === "verified" && s.consent_signed ? "Creator, verified" : `Creator, ID ${s.id_status ?? "none"}`) :
  s.role === "admin" ? "Admin" : "Fan";

/** Admin-only list of every account that signed up. */
export default async function Signups({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const all = await listSignups();
  if (!all) return <div className="page"><h1>Admins only</h1><p className="muted">Log in with the admin account.</p></div>;
  const now = Date.now(), day = 864e5;
  const since = (ms: number) => all.filter((s) => now - Date.parse(s.signed_up_at) < ms).length;
  const needle = q.trim().toLowerCase();
  const rows = needle ? all.filter((s) => `${s.email} ${s.handle ?? ""} ${s.display_name ?? ""}`.toLowerCase().includes(needle)) : all;
  const stats: [string, number][] = [
    ["Total", all.length], ["Last 24h", since(day)], ["Last 7 days", since(7 * day)],
    ["Fans", all.filter((s) => s.role === "buyer").length], ["Creators", all.filter((s) => s.role === "model").length],
    ["Unfinished", all.filter((s) => !s.onboarded).length],
  ];
  return (
    <div className="page">
      <div className="row"><h1 style={{ margin: 0 }}>Sign-ups</h1><Link href="/admin" className="cta ghost">Back</Link></div>
      {isDemo && <p className="muted">Demo mode: the site has no database keys, so nothing is recorded yet.</p>}
      <div className="card" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, textAlign: "center" }}>
        {stats.map(([k, v]) => <div key={k}><b style={{ fontSize: 22 }}>{v}</b><div className="muted">{k}</div></div>)}
      </div>
      <form className="row" style={{ gap: 8 }}>
        <input name="q" defaultValue={q} placeholder="Search email or handle" style={{ flex: 1 }} />
        <button className="cta ghost" type="submit">Search</button>
        <a className="cta ghost" href="/api/admin/signups/export">CSV</a>
      </form>
      {rows.map((s) => (
        <div className="card" key={s.id}>
          <div className="row">
            <b>{s.handle ? <Link href={`/u/${s.handle}`}>@{s.handle}</Link> : s.email}</b>
            <span className="status">{stage(s)}</span>
          </div>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {s.handle ? `${s.email} · ` : ""}Joined {fmtDate(s.signed_up_at)}
            {s.last_sign_in_at ? ` · Last login ${fmtDate(s.last_sign_in_at)}` : ""}{s.banned ? " · Banned" : ""}
          </p>
        </div>
      ))}
      {rows.length === 0 && <p className="muted">{needle ? "No matches." : "No sign-ups yet."}</p>}
    </div>
  );
}
