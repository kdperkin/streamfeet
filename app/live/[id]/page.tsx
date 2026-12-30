import { fanPass } from "@/lib/affiliate-access";
import { notFound, redirect } from "next/navigation";
import LiveRoom from "@/components/LiveRoom";
import { isDemo } from "@/lib/config";
import { getFollowing, getStream } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function WatchLive({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getStream(id);
  if (!s) notFound();
  if (s.stream.status !== "live") redirect(`/u/${s.model.handle}`);
  let hasAccess = s.stream.access !== "paid";
  if (!hasAccess && !isDemo) {
    const sb = await supabaseServer();
    const { data: { user } } = await sb.auth.getUser();
    if (user) hasAccess = !!(await sb.rpc("has_stream_access", { p_stream: id, p_user: user.id })).data || await fanPass(user.id,s.model.id);
  }
  const following = await getFollowing().catch(() => null);
  return <LiveRoom stream={s.stream} model={s.model} demo={isDemo} hasAccess={hasAccess} following={following && following.includes(s.model.id)} />;
}
