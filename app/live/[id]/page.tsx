import { notFound, redirect } from "next/navigation";
import LiveRoom from "@/components/LiveRoom";
import { isDemo, liveEnabled } from "@/lib/config";
import { getStream } from "@/lib/data";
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
    if (user) hasAccess = !!(await sb.rpc("has_stream_access", { p_stream: id, p_user: user.id })).data;
  }
  return <LiveRoom stream={s.stream} model={s.model} demo={isDemo || !liveEnabled} hasAccess={hasAccess} />;
}
