import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase/server";

const METHODS = ["paxum", "bank_wire", "ach", "crypto_usdc"];

/** Model saves where to be paid. Payouts run from the earnings ledger (manual or scheduled). */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me || me.role !== "model") return NextResponse.json({ error: "Models only" }, { status: 403 });
  if (!METHODS.includes(b.method) || !String(b.destination ?? "").trim())
    return NextResponse.json({ error: "Pick a payout method and enter details" }, { status: 400 });
  const { error } = await supabaseAdmin().from("profiles").update({ payout_method: b.method,
    payout_destination: String(b.destination).slice(0, 200), payouts_enabled: true }).eq("id", me.id);
  if (error) { console.error("payout save", error.message); return NextResponse.json({ error: "Couldn't save your payout account. Try again later." }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}
