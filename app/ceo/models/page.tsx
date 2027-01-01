import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import { ceoWho } from "@/lib/ceo-who";
import { isDemo } from "@/lib/config";
import { fmtDate } from "@/lib/consent-records";
import { trackModels } from "@/lib/model-tracker";
import { money } from "@/lib/types";

export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? fmtDate(iso).replace(/, \d+:\d+.*$/, "") : "never");

/** Tracks the models who signed up: what they still need to do, posts, lives, followers and earnings. */
export default async function Models({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (isDemo) return <div className="page"><h1>My models</h1><p className="muted">This needs the live database.</p></div>;
  const me = await ceoWho();
  const data = me && await trackModels(me);
  if (!data) return <AdminGate next="/ceo/models" />;
  const all = (await searchParams).show === "all";
  const list = all ? data.models : data.models.filter((m) => m.mine);
  const total = (k: "earned" | "earned30") => list.reduce((n, m) => n + m[k], 0);
  return (
    <div className="page">
      <div className="row"><h1 style={{ margin: 0 }}>My models</h1><Link href="/ceo" className="cta ghost">Back</Link></div>
      <div style={{ display: "flex", gap: 8, margin: "0 0 12px" }}>
        <Link href="/ceo/models" className={all ? "cta ghost" : "cta"}>From my links</Link>
        <Link href="/ceo/models?show=all" className={all ? "cta" : "cta ghost"}>All models</Link>
      </div>
      <div className="row" style={{ gap: 8, marginBottom: 12 }}>
        <div className="mini"><b>{list.length}</b><span className="muted">Models</span></div>
        <div className="mini"><b>{list.filter((m) => m.stage === "ready" || m.stage === "active").length}</b><span className="muted">Verified</span></div>
        <div className="mini"><b>{money(total("earned30"))}</b><span className="muted">Earned, 30 days</span></div>
        <div className="mini"><b>{money(total("earned"))}</b><span className="muted">Earned, total</span></div>
      </div>
      {!all && data.unfinished > 0 && <p className="muted">{data.unfinished} more joined with your links but haven't picked fan or model yet.</p>}
      {list.map((m) => (
        <div className="card" key={m.id}>
          <div className="row"><b><Link href={`/u/${m.handle}`}>@{m.handle}</Link></b>
            {m.liveId ? <Link href={`/live/${m.liveId}`} className="status">🔴 Live now</Link> : m.stage === "review" ? <Link href="/ceo#ids" className="status">{m.step}</Link> : <span className="status">{m.step}</span>}</div>
          <div className="row" style={{ gap: 8, margin: "10px 0" }}>
            <div className="mini"><b>{m.posts}</b><span className="muted">Posts</span></div>
            <div className="mini"><b>{m.lives}</b><span className="muted">Lives</span></div>
            <div className="mini"><b>{m.followers}</b><span className="muted">Followers</span></div>
            <div className="mini"><b>{money(m.earned)}</b><span className="muted">Earned</span></div>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            Joined {day(m.joined)}{m.link ? ` with ${m.link}` : ""} · Last login {day(m.lastLogin)} · Last post or live {day(m.lastActive)}
            {m.waiting > 0 ? ` · ${m.waiting} waiting for photo review` : ""}
          </p>
          <p className="muted" style={{ margin: "4px 0 0", overflowWrap: "anywhere" }}>{m.email}</p>
        </div>
      ))}
      {list.length === 0 && <p className="muted">{all ? "No models yet." : <>No models have joined with your links yet. <Link href="/ceo/links">Share a link</Link> and they'll show up here.</>}</p>}
    </div>
  );
}
