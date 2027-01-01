import { supabaseAdmin } from "@/lib/supabase/server";

export type PlatformEarnings = { spent: number; creators: number; ours: number; ours30: number; gifts: number; tickets: number; photos: number };

/** Adds up a column over a whole table, 1000 rows at a time (Supabase's page limit). */
export async function rows(table: string, cols: string, order: string[]): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabaseAdmin().from(table).select(cols);
    for (const o of order) q = q.order(o);
    const { data, error } = await q.range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

/** What fans spent on creators, what the creators got, and what Streamfeet kept. Refunded sales cancel out. */
export async function platformEarnings(): Promise<PlatformEarnings> {
  const [gifts, tickets, photos, earned] = await Promise.all([
    rows("gifts", "amount_cents, created_at", ["id"]),
    rows("stream_tickets", "amount_cents, created_at", ["stream_id", "user_id"]),
    rows("purchases", "amount_cents, created_at", ["id"]),
    rows("earnings", "amount_cents, created_at", ["id"]),
  ]);
  const since = Date.now() - 30 * 86400_000;
  const sum = (r: any[], recent = false) => r.reduce((a, x) => a + (!recent || Date.parse(x.created_at) >= since ? x.amount_cents : 0), 0);
  const spent = sum(gifts) + sum(tickets) + sum(photos), creators = sum(earned);
  return { spent, creators, ours: spent - creators, gifts: sum(gifts), tickets: sum(tickets), photos: sum(photos),
    ours30: sum(gifts, true) + sum(tickets, true) + sum(photos, true) - sum(earned, true) };
}
