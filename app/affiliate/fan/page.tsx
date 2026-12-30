import { affiliatePermissions } from "@/lib/affiliate-access";
import { notFound } from "next/navigation";
import { searchCreators } from "@/lib/data";
export const dynamic = "force-dynamic";

export default async function Fan({searchParams}:{searchParams:Promise<{q?:string; live?:string}>}) {
  if (!(await affiliatePermissions())?.fan) notFound();
  const {q,live} = await searchParams;
  const query = typeof q === "string" ? q.slice(0,50) : "";
  const results = await searchCreators(query,live==="1").catch(()=>null);
  const real = results?.filter(r=>!r.model.mockup);
  return <main className="page">
    <a href="/affiliate">‹ My referrals</a>
    <h1>Fan view</h1>
    <p className="muted">Creator posts, replays and live admission included. Gifts and tips cost extra.</p>
    <form><input name="q" placeholder="Creator name or @handle" aria-label="Creator" defaultValue={query}/>
      <label><input type="checkbox" style={{width:"auto"}} name="live" value="1" defaultChecked={live==="1"}/> Live now</label>
      <button className="cta full">Find creators</button></form>
    {!real ? <p>Search unavailable.</p> : !real.length ? <p>No creators found.</p> :
      real.map(({model,liveId})=><div key={model.id} className="card row">
        <a style={{flex:1}} href={"/u/"+encodeURIComponent(model.handle)}><b>@{model.handle}</b><br/>{model.displayName}</a>
        {liveId && <a className="cta" href={"/live/"+liveId}>Join live</a>}
      </div>)}
  </main>;
}
