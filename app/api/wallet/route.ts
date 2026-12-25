import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { demoWallet } from "@/lib/demo-data";
import { supabaseServer } from "@/lib/supabase/server";

/** GET -> fan balance + history; for models also earnings balance + withdrawals */
export async function GET() {
  if (isDemo) return NextResponse.json(demoWallet());
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sb = await supabaseServer();
  const [{ data: w }, { data: txns }] = await Promise.all([
    sb.from("wallets").select("balance_cents").eq("user_id", me.id).maybeSingle(),
    sb.from("wallet_txns").select("kind, amount_cents, note, created_at").eq("user_id", me.id).order("created_at", { ascending: false }).limit(50),
  ]);
  const out: Record<string, unknown> = { role: me.role, balanceCents: w?.balance_cents ?? 0, txns: txns ?? [] };
  if (me.role === "model") {
    const [{ data: bal }, { data: payouts }, { data: prof }] = await Promise.all([
      sb.rpc("model_balance").single(),
      sb.from("payouts").select("amount_cents, method, status, created_at, paid_at").eq("model_id", me.id).order("created_at", { ascending: false }).limit(20),
      sb.rpc("my_payout").maybeSingle<{ payout_method: string | null; payouts_enabled: boolean }>(),
    ]);
    out.earnings = bal; out.payouts = payouts ?? []; out.payoutMethod = prof?.payouts_enabled ? prof.payout_method : null;
  }
  return NextResponse.json(out);
}
