import { affiliatePermissions } from "@/lib/affiliate-access";
import { supabaseAdmin } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
export async function POST(req:Request) {
  const a = await affiliatePermissions();
  if (!a?.review || !req.headers.get("content-type")?.startsWith("application/json") ||
      req.headers.get("origin") !== new URL(req.url).origin)
    return NextResponse.json({error:"Access denied"},{status:403});
  const b = await req.json().catch(()=>null);
  if (typeof b?.approve !== "boolean" || typeof b.id !== "string")
    return NextResponse.json({error:"Invalid decision"},{status:400});
  const {error} = await supabaseAdmin().rpc("affiliate_decide",{
    actor:a.id,submission_id:b.id,decision:b.approve,full_name:b.legalName||null,
    dob:b.dob||null,kind:b.idType||null,digits:b.last4||null,expiry:b.expiry||null,reason:b.reason||null
  });
  if (error) return NextResponse.json({error:"Review not saved. Check the details and refresh the queue."},{status:409});
  return NextResponse.json({ok:true});
}
