import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { config } from "@/lib/config";
import { same } from "@/lib/ceo-session";
import { paypalAccountFromCode, paypalConnectEnabled } from "@/lib/paypal-payouts";
import { supabaseAdmin } from "@/lib/supabase/server";

/** PayPal sends the creator back here. Saves their PayPal account ID as the payout account. */
export async function GET(req: Request) {
  const go = (s: string) => {
    const r = NextResponse.redirect(new URL(`/settings/payouts?payout=${s}`, config.siteUrl));
    r.cookies.set("sf_pp_state", "", { maxAge: 0, path: "/api/paypal/connect" });
    return r;
  };
  const q = new URL(req.url).searchParams;
  const me = await getMe();
  const [state, userId] = ((await cookies()).get("sf_pp_state")?.value ?? "").split(".");
  if (!paypalConnectEnabled() || me?.role !== "model" || !state || userId !== me.id || !same(q.get("state") ?? "", state)) return go("failed");
  const code = q.get("code");
  if (!code) return go("cancelled");
  try {
    const account = await paypalAccountFromCode(code);
    if (!account) return go("failed");
    const { error } = await supabaseAdmin().rpc("save_payout_account", { p_user: me.id, p_method: "paypal", p_destination: account, p_connected: true });
    return go(error ? "failed" : "connected");
  } catch (e) {
    console.error("paypal connect", e);
    return go("failed");
  }
}
