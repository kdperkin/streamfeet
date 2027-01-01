import { randomBytes } from "node:crypto";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AdminGate from "@/components/AdminGate";
import LinkShare from "@/components/LinkShare";
import { adminAccess } from "@/lib/admin-access";
import { CEO_COOKIE, ceoFromToken, type CeoId } from "@/lib/ceo-session";
import { config, isDemo } from "@/lib/config";
import { fmtDate } from "@/lib/consent-records";
import { supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const CODE = /^[a-z0-9][a-z0-9_-]{2,39}$/;
const notices: Record<string, string> = {
  created: "Your link is ready. Copy it or share it.", paused: "Link paused. New people can't be counted on it.", resumed: "Link is on again.",
  invalid: "Use 3 to 40 letters, numbers, dashes or underscores.", taken: "That name is taken. Try another one.", failed: "That didn't work. Try again.",
};

/** Which CEO login is using this page. An admin account counts as the main CEO. */
async function who(): Promise<CeoId | null> {
  if (isDemo || !(await adminAccess()).ok) return null;
  return (await ceoFromToken((await cookies()).get(CEO_COOKIE)?.value)) ?? "ceo";
}

async function manage(form: FormData) {
  "use server";
  const me = await who();
  if (!me) redirect("/ceo/login?next=/ceo/links");
  const db = supabaseAdmin();
  const action = form.get("action");
  const typed = String(form.get("code") ?? "").trim().toLowerCase().replace(/\s+/g, "-");
  if (action === "create") {
    const code = typed || randomBytes(4).toString("hex");
    if (!CODE.test(code)) redirect("/ceo/links?notice=invalid");
    const { error } = await db.from("affiliate_links").insert({ code, ceo_login: me });
    if (error) console.error("ceo link", error.message);
    redirect(`/ceo/links?notice=${!error ? "created" : error.code === "23505" ? "taken" : "failed"}`);
  }
  if (action !== "pause" && action !== "resume") redirect("/ceo/links?notice=failed");
  // You can only pause your own links.
  const { data, error } = await db.from("affiliate_links").update({ active: action === "resume" }).eq("code", typed).eq("ceo_login", me).select("code");
  redirect(`/ceo/links?notice=${error || !data?.length ? "failed" : action === "resume" ? "resumed" : "paused"}`);
}

type Row = { code: string; active: boolean; ceo_login: CeoId; affiliate_referrals: { person: string; joined: string }[] };

/** Link generator: make a sign-up link, share it, and see who joined through it. */
export default async function Links({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (isDemo) return <div className="page"><h1>Sign-up links</h1><p className="muted">Links need the live database.</p></div>;
  const me = await who();
  if (!me) return <AdminGate next="/ceo/links" />;
  const { notice = "" } = await searchParams;
  const db = supabaseAdmin();
  const { data, error } = await db.from("affiliate_links").select("code, active, ceo_login, affiliate_referrals(person, joined)")
    .not("ceo_login", "is", null).order("created_at", { ascending: false });
  const links = (data ?? []) as unknown as Row[];
  links.sort((a, b) => Number(b.ceo_login === me) - Number(a.ceo_login === me)); // your own first
  const ids = links.flatMap((l) => l.affiliate_referrals.map((r) => r.person));
  const people = new Map<string, { handle: string; role: string }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data: ps } = await db.from("profiles").select("id, handle, role").in("id", ids.slice(i, i + 100));
    ps?.forEach((p) => people.set(p.id, p));
  }
  const name = (id: CeoId) => (id === me ? "You" : id === "ceo2" ? process.env.CEO2_USERNAME ?? "Second CEO" : "CEO");
  const mine = links.filter((l) => l.ceo_login === me).reduce((n, l) => n + l.affiliate_referrals.length, 0);
  return (
    <div className="page">
      <div className="row"><h1 style={{ margin: 0 }}>Sign-up links</h1><Link href="/ceo" className="cta ghost">Back</Link></div>
      <p className="muted">Make a link and share it. Fans and creators can both join with it. You've brought in <b>{mine}</b> so far.</p>
      <form className="card" action={manage}>
        <input name="code" aria-label="Link name" placeholder="Name your link (optional)" maxLength={40} autoCapitalize="none" autoComplete="off" />
        <button className="cta full" name="action" value="create">Make a link</button>
        <p className="muted" style={{ marginBottom: 0 }}>Example: instagram. Leave it blank and we'll pick one.</p>
      </form>
      {Object.hasOwn(notices, notice) && <p role="status">{notices[notice]}</p>}
      {error && <p role="alert">Couldn't load the links. Refresh to try again.</p>}
      {links.map((l) => (
        <div className="card" key={l.code}>
          <div className="row"><b>{l.code}</b><span className="status">{name(l.ceo_login)}{l.active ? "" : " · paused"}</span></div>
          <LinkShare url={`${config.siteUrl}/login?ref=${l.code}`} off={!l.active} />
          {l.ceo_login === me && (
            <form action={manage}>
              <input type="hidden" name="code" value={l.code} />
              <button className="cta ghost" name="action" value={l.active ? "pause" : "resume"}>{l.active ? "Pause" : "Turn back on"}</button>
            </form>
          )}
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: "pointer" }}>{l.affiliate_referrals.length} joined</summary>
            {[...l.affiliate_referrals].sort((a, b) => b.joined.localeCompare(a.joined)).map((r) => {
              const p = people.get(r.person);
              return (
                <div className="row" key={r.person} style={{ marginTop: 8 }}>
                  {p ? <Link href={`/u/${p.handle}`}>@{p.handle}</Link> : <span>Hasn't finished signing up</span>}
                  <span className="muted">{p ? (p.role === "model" ? "Creator · " : "Fan · ") : ""}{fmtDate(r.joined)}</span>
                </div>
              );
            })}
          </details>
        </div>
      ))}
      {!error && links.length === 0 && <p className="muted">No links yet. Make your first one above.</p>}
    </div>
  );
}
