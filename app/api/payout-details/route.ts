import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { isEmail, PAYOUT_METHODS } from "@/lib/payout-methods";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Model saves where to be paid. Stored in payout_accounts, which only the model and admins can read. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ ok: true, demo: true });
  const me = await getMe();
  if (!me || me.role !== "model") return NextResponse.json({ error: "Models only" }, { status: 403 });
  const destination = String(b.destination ?? "").trim().slice(0, 200);
  if (!Object.hasOwn(PAYOUT_METHODS, String(b.method)) || !destination)
    return NextResponse.json({ error: "Pick a payout method and enter details" }, { status: 400 });
  if (b.method === "paypal" && !isEmail(destination))
    return NextResponse.json({ error: "Enter the email you use for PayPal" }, { status: 400 });
  const { error } = await supabaseAdmin().rpc("save_payout_account", { p_user: me.id, p_method: b.method, p_destination: destination });
  if (error) { console.error("payout details", error.message); return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}
