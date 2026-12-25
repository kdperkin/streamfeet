import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { fromRow } from "@/lib/settings";
import { supabaseServer } from "@/lib/supabase/server";

/** GET -> which dots the bottom menu shows, following the person's notification settings. */
export async function GET() {
  if (isDemo) return NextResponse.json({ messages: true, live: true });
  const off = { messages: false, live: false };
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json(off);
  const { data } = await sb.from("user_settings").select("*").eq("user_id", user.id).maybeSingle();
  const s = fromRow(data);
  const [unread, live] = await Promise.all([
    // Row rules already limit this to my own chats
    s.notifyMessages ? sb.from("messages").select("id", { count: "exact", head: true }).neq("sender_id", user.id).is("read_at", null) : null,
    s.notifyLive ? sb.rpc("search_creators", { p_live_only: true, p_limit: 5 }) : null,
  ]);
  const liveRows = (live?.data ?? []) as { id: string }[];
  return NextResponse.json({ messages: (unread?.count ?? 0) > 0, live: liveRows.some((r) => r.id !== user.id) });
}
