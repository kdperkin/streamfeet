import { affiliatePermissions } from "@/lib/affiliate-access";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import IdReview from "@/components/IdReview";
export const dynamic = "force-dynamic";
type Pending = { submission:string; handle:string; submitted_at:string; has_back:boolean };

export default async function Reviews({searchParams}:{searchParams:Promise<{id?:string}>}) {
  const a = await affiliatePermissions();
  if (!a?.review) notFound();
  const {id} = await searchParams;
  const {data,error} = await supabaseAdmin().rpc("affiliate_pending",{actor:a.id});
  const rows:Pending[] = data ?? [];
  const item = rows.find(row=>row.submission===id);
  const url = "/api/affiliate/document?id="+item?.submission+"&side=";
  return <main className="page"><a href="/affiliate">‹ My referrals</a>
    <h1>Creator ID review</h1>
    <p className="muted">Only pending referrals appear here. Do not save or share identity documents.</p>
    {error ? <p>Queue unavailable.</p> : item ? <>
      <a href="/affiliate/reviews">All pending submissions</a>
      <IdReview affiliate sub={{id:item.submission,handle:item.handle,created_at:item.submitted_at,
        front:url+"front",back:item.has_back?url+"back":undefined,selfie:url+"selfie"}}/>
    </> : rows.length ? rows.map(r=><a className="card row" key={r.submission} href={"/affiliate/reviews?id="+r.submission}>
      @{r.handle} · {r.submitted_at.slice(0,10)} · Review ›</a>) : <p>No pending submissions.</p>}
  </main>;
}
