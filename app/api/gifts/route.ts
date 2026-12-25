import { after, NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo, liveEnabled } from "@/lib/config";
import { sendToRoom } from "@/lib/livekit";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

const FRIENDLY: Record<string, string> = {
  "insufficient balance": "Not enough in your wallet",
  "invalid gift or stream": "This live has ended",
  "cannot gift yourself": "You can't send gifts to yourself",
  "gifts off": "This creator has gifts turned off",
  blocked: "You can't send gifts to this creator",
};

/** POST { streamId, giftId } — deducts from wallet, credits model (see send_gift in SQL), then shows it to the whole live. */
export async function POST(req: Request) {
  const { streamId, giftId } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("send_gift", { p_stream: streamId, p_gift: giftId });
  if (error) {
    if (!FRIENDLY[error.message]) console.error("gift", error.message);
    return NextResponse.json({ error: FRIENDLY[error.message] ?? "Gift didn't send. You weren't charged." }, { status: 400 });
  }
  // The gift is paid. Showing it must never make it look failed, so this runs after the reply and only logs.
  if (liveEnabled) after(async () => {
    try {
      const db = supabaseAdmin();
      const [{ data: s }, { data: p }] = await Promise.all([
        db.from("streams").select("room_name").eq("id", streamId).single(),
        db.from("profiles").select("avatar_url").eq("id", me.id).single(),
      ]);
      if (s) await sendToRoom(s.room_name, { t: "gift", gift: giftId, from: me.handle, fromId: me.id, avatar: p?.avatar_url ?? null });
    } catch (e) { console.error("showing gift failed", e); }
  });
  return NextResponse.json({ ok: true });
}
