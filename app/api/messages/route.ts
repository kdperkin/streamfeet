import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { demoThreads } from "@/lib/demo-data";
import { supabaseServer } from "@/lib/supabase/server";

/** GET -> my conversations: other person, last message, unread count. */
export async function GET() {
  if (isDemo) {
    return NextResponse.json(demoThreads().map((t) => {
      const last = t.messages[t.messages.length - 1];
      return { id: t.id, other: t.other, last: last.body, lastMine: last.mine, at: last.at, unread: t.id === "c1" ? 1 : 0 };
    }));
  }
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data: convs } = await sb.from("conversations")
    .select("id, user_a, user_b, last_message_at, a:profiles!conversations_user_a_fkey(id, handle, display_name, avatar_url, role), b:profiles!conversations_user_b_fkey(id, handle, display_name, avatar_url, role)")
    .order("last_message_at", { ascending: false }).limit(100);
  const out = await Promise.all((convs ?? []).map(async (c: any) => {
    const o = c.user_a === user.id ? c.b : c.a;
    const [{ data: last }, { count }] = await Promise.all([
      sb.from("messages").select("body, sender_id, created_at").eq("conversation_id", c.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      sb.from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", c.id).neq("sender_id", user.id).is("read_at", null),
    ]);
    return { id: c.id, other: { id: o.id, handle: o.handle, displayName: o.display_name || o.handle, avatarUrl: o.avatar_url, creator: o.role === "model" },
      last: last?.body ?? "", lastMine: last?.sender_id === user.id, at: last?.created_at ?? c.last_message_at, unread: count ?? 0 };
  }));
  return NextResponse.json(out);
}
