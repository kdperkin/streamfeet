import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { demoThreads } from "@/lib/demo-data";
import { moderateText } from "@/lib/moderation";
import { supabaseServer } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };

/** GET -> the other person + last 200 messages (marks them read).  POST { body } -> send. */
export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  if (isDemo) {
    const t = demoThreads().find((x) => x.id === id);
    return t ? NextResponse.json({ me: "m1", other: t.other, messages: t.messages }) : NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const { data: c } = await sb.from("conversations").select("user_a, user_b").eq("id", id).maybeSingle();
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const otherId = c.user_a === user.id ? c.user_b : c.user_a;
  const [{ data: o }, { data: msgs }, { data: receipts }] = await Promise.all([
    sb.from("profiles").select("id, handle, display_name, avatar_url, role").eq("id", otherId).single(),
    sb.from("messages").select("id, sender_id, body, created_at, read_at").eq("conversation_id", id).order("created_at", { ascending: false }).limit(200),
    sb.rpc("shows_read_receipts", { p_user: otherId }),
  ]);
  await sb.rpc("mark_read", { p_conv: id });
  return NextResponse.json({
    me: user.id,
    other: { id: o?.id, handle: o?.handle, displayName: o?.display_name || o?.handle, avatarUrl: o?.avatar_url, role: o?.role },
    messages: (msgs ?? []).reverse().map((m) => ({ id: m.id, mine: m.sender_id === user.id, body: m.body, at: m.created_at, read: !!m.read_at && receipts !== false })),
  });
}

export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const { body } = await req.json().catch(() => ({}));
  const text = String(body ?? "").trim().slice(0, 2000);
  if (!text) return NextResponse.json({ error: "Empty message" }, { status: 400 });
  if (!moderateText(text).allowed) return NextResponse.json({ error: "That message isn't allowed" }, { status: 400 });
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("send_message", { p_conv: id, p_body: text });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, id: data });
}
