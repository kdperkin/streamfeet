import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

/** GET -> { top: who gave the most in this live, biggest first; counts: how many of each gift, for the gift goal } */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (isDemo) return NextResponse.json({ counts: { rose: 12, heels: 2 }, top: [
    { id: "f1", handle: "toefan22", avatarUrl: null, cents: 4600 }, { id: "f3", handle: "archlover", avatarUrl: null, cents: 2500 },
    { id: "f2", handle: "solemate", avatarUrl: null, cents: 900 }] });
  if (!(await getMe())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const db = supabaseAdmin();
  const total = new Map<string, number>(), counts: Record<string, number> = {};
  // The database hands out at most 1,000 rows at a time
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("gifts").select("sender_id, gift_id, amount_cents").eq("stream_id", id).order("id").range(from, from + 999);
    if (error) { console.error("gifters", error.message); return NextResponse.json({ error: "Couldn't load" }, { status: 500 }); }
    for (const g of data) { total.set(g.sender_id, (total.get(g.sender_id) ?? 0) + g.amount_cents); counts[g.gift_id] = (counts[g.gift_id] ?? 0) + 1; }
    if (data.length < 1000) break;
  }
  const ids = [...total.keys()];
  if (!ids.length) return NextResponse.json({ top: [], counts });
  const top = ids.sort((a, b) => total.get(b)! - total.get(a)!).slice(0, 50);
  const { data: people } = await db.from("profiles").select("id, handle, avatar_url").in("id", top);
  const by = new Map((people ?? []).map((p) => [p.id, p]));
  return NextResponse.json({ counts, top: top.filter((x) => by.has(x))
    .map((x) => ({ id: x, handle: by.get(x)!.handle, avatarUrl: by.get(x)!.avatar_url, cents: total.get(x) })) });
}
