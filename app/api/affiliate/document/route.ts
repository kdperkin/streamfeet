import { affiliatePermissions } from "@/lib/affiliate-access";
import { supabaseAdmin } from "@/lib/supabase/server";
export async function GET(req:Request) {
  const a = await affiliatePermissions();
  const q = new URL(req.url).searchParams;
  const id = q.get("id"), side = q.get("side");
  const deny = () => new Response(null,{status:404});
  if (!a?.review || !id || !side || !["front","back","selfie"].includes(side)) return deny();
  const db = supabaseAdmin();
  const pending = await db.rpc("affiliate_pending",{actor:a.id}).eq("submission",id).maybeSingle();
  if (!pending.data || pending.error) return deny();
  const {data:r} = await db.from("id_verifications").select("user_id,front_path,back_path,selfie_path")
    .eq("id",id).eq("status","submitted").maybeSingle();
  const path = side==="front" ? r?.front_path : side==="back" ? r?.back_path : r?.selfie_path;
  if (!r || !path || !path.startsWith(r.user_id+"/") || path.includes("..")) return deny();
  const {data} = await db.storage.from("id-docs").download(path);
  if (!data || !["image/jpeg","image/png","image/webp","image/avif"].includes(data.type)) return deny();
  return new Response(data,{headers:{
    "Content-Type":data.type,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":"default-src 'none'; sandbox","Cross-Origin-Resource-Policy":"same-origin"
  }});
}
