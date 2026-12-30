"use client";
import { useEffect, useState } from "react";

type Person = { handle: string; joined: string; creator: boolean; cents: number };
type Campaign = { code: string; active: boolean; people: Person[] };
const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const commission = (c: number) => Math.round(c / 5);
const notices: Record<string, string> = {
  invalid: "Use 3–40 letters, numbers, underscores or hyphens. Start with a letter or number.",
  taken: "That link is taken. Try a different name.", failed: "Change failed. Please retry.",
  saved: "Link saved.", denied: "Please sign in again."
};

export default function Portal({ links, manage, notice }: {
  links: Campaign[]; manage: (data: FormData) => Promise<void>; notice?: string
}) {
  const [origin, setOrigin] = useState("");
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [demo, setDemo] = useState("");
  const [following, setFollowing] = useState(false);
  useEffect(() => { setOrigin(location.origin); }, []);
  const people = links.flatMap(l => l.people.map(p => ({ ...p, code: l.code })))
    .filter(p => (!filter || p.code === filter) && p.handle.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b) => Date.parse(b.joined) - Date.parse(a.joined));
  const total = people.reduce((sum,p) => sum + p.cents, 0);
  const share = people.reduce((sum,p) => sum + commission(p.cents), 0);
  return <main className="page partner">
    <style>{`
      .partner{padding:24px 17px 96px;color:white}
      .partner .line{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
      .partner h1{font-size:28px;letter-spacing:-1px;margin:12px 0 18px}
      .partner h2{font-size:18px;margin:24px 0 12px}
      .partner .box{background:#15151e;border:1px solid #302d40;border-radius:16px;padding:15px;margin:10px 0;overflow-wrap:anywhere}
      .partner .summary{background:linear-gradient(115deg,#4e163c,#241846);border-color:#86446f}
      .partner small{color:#c9bed4;display:block;font-size:13px;line-height:1.6}
      .partner .sum{font-size:34px;letter-spacing:-1px;margin:6px 0 18px;font-weight:750}
      .partner button,.partner input,.partner select{font:inherit;font-size:14px;color:white;border-radius:11px;border:1px solid #484358;background:#201f2d;padding:11px;min-width:0;max-width:100%}
      .partner button{cursor:pointer;font-weight:650}
      .partner button:disabled{opacity:.45}
      .partner button.primary{background:#ff85cb;color:#230824;border-color:transparent}
      .partner input{flex:1;width:100%}
      .partner .accent{color:#ff95d2;font-weight:700}
      .partner .entry{padding:14px 0;border-bottom:1px solid #302d40}
      .partner button:focus-visible{outline:2px solid #7feaff}
    `}</style>
    <div className="line"><b className="accent">StreamFeet · Affiliate</b><a href="/affiliate">Refresh</a></div>
    <h1>My referrals</h1>
    <section className="box summary">
      <small>Estimated commission · 20% {filter || search ? "· Filtered" : "· All time"}</small>
      <div className="sum">{usd(share)}</div>
      <div className="line"><div><strong>{people.length}</strong><small>Sign-ups</small></div>
        <div><strong>{people.filter(p=>p.cents>0).length}</strong><small>Earners</small></div>
        <div><strong>{usd(total)}</strong><small>Creator earnings</small></div></div>
    </section>
    <small>Estimates use recorded creator earnings, including adjustments. No payments are sent here.</small>
    <h2>Creator sign-up links</h2>
    <form action={manage} className="line">
      <input aria-label="Custom link name" name="code" placeholder="Custom name (optional)" maxLength={40}/>
      <button name="action" value="create" className="primary">Create link</button>
    </form>
    <small>Leave blank to generate a unique link.</small>
    <div role="status">{message || (typeof notice === "string" && Object.prototype.hasOwnProperty.call(notices,notice) ? notices[notice] : "")}</div>
    {links.map(l => {
      const url = origin + "/login?ref=" + l.code;
      return <article key={l.code} className="box">
        <div className="line"><b>{l.code}</b><small>{l.people.length} sign-ups · {l.active ? "Active" : "Paused"}</small></div>
        <small style={{margin:"10px 0",userSelect:"all"}}>{url}</small>
        <form action={manage} className="line">
          <input type="hidden" name="code" value={l.code}/>
          <button type="button" disabled={!origin || !l.active} onClick={async()=>{
            try { await navigator.clipboard.writeText(url);setMessage("Copied " + l.code); }
            catch { setMessage("Select the link above and copy it manually."); }
          }}>Copy link</button>
          <button name="action" value={l.active?"pause":"resume"}>{l.active?"Pause":"Resume"}</button>
        </form>
      </article>;
    })}
    <h2>People who joined</h2>
    <div className="line">
      <input type="search" aria-label="Search handles" placeholder="Search handles" value={search} onChange={e=>setSearch(e.target.value)}/>
      <select aria-label="Filter by link" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="">All links</option>{links.map(l=><option key={l.code}>{l.code}</option>)}
      </select>
    </div>
    {!people.length && <p>{filter || search ? "No matches." : "Completed sign-ups will appear here."}</p>}
    {people.map(p=><details key={p.handle} className="entry">
      <summary style={{cursor:"pointer"}}>@{p.handle} · <span className="accent">{usd(commission(p.cents))} commission</span></summary>
      <small>{p.creator?"Creator":"Fan"} · Joined {p.joined.slice(0,10)} via {p.code}</small>
      <div className="line">Earnings <b>{usd(p.cents)}</b></div>
    </details>)}
    <h2>Demo views</h2>
    <div className="line">{["Fan","Creator"].map(v=><button key={v} aria-pressed={demo===v}
      className={demo===v?"primary":""} onClick={()=>setDemo(demo===v?"":v)}>{v} demo</button>)}</div>
    {demo && <section className="box"><small>Sample data · {demo} preview</small>
      {demo==="Fan" ? <><h2>Explore creators</h2><div className="line">@studio_demo
        <button onClick={()=>setFollowing(!following)}>{following?"Following":"Follow"}</button></div>
        <p>New collection · 6 photos</p><small>Next live · Friday at 7 PM</small></> :
        <><h2>Creator studio</h2><div className="sum">$80.00</div><small>Photo earnings $55 · Gifts $25</small>
          <details><summary>Latest collection</summary><p>6 photos · 11 unlocks · $55 earned</p></details></>}
      <button onClick={()=>setDemo("")}>Close preview</button>
    </section>}
  </main>;
}
