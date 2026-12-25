// NOWPayments: fans pay in crypto on a hosted page, coins land in their wallet. Docs:
//   https://documenter.getpostman.com/view/7907941/2s93JusNJt
// Keys come ONLY from env vars (set by hand in Vercel). Nothing here is ever sent to the browser.
import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "@/lib/config";

const sandbox = () => process.env.NOWPAYMENTS_SANDBOX === "on";
/** Test money must never buy real coins, so sandbox keys don't switch crypto on for the live site. */
export const nowPaymentsEnabled = () =>
  !!(process.env.NOWPAYMENTS_API_KEY && process.env.NOWPAYMENTS_IPN_SECRET) && !(sandbox() && process.env.VERCEL_ENV === "production");
const api = () => (sandbox() ? "https://api-sandbox.nowpayments.io" : "https://api.nowpayments.io");

async function np(path: string, init: RequestInit = {}) {
  const r = await fetch(`${api()}${path}`, { ...init, cache: "no-store",
    headers: { "x-api-key": process.env.NOWPAYMENTS_API_KEY!, "content-type": "application/json" } });
  if (!r.ok) throw new Error(`NOWPayments ${path.split("/")[2]} failed (${r.status})`);
  return r.json();
}

/** Creates the hosted payment page. The fan picks the coin there. */
export async function createCryptoInvoice(orderId: string, cents: number): Promise<string> {
  const site = config.siteUrl.replace(/\/$/, "");
  const j = await np("/v1/invoice", { method: "POST", body: JSON.stringify({
    price_amount: cents / 100, price_currency: "usd", order_id: orderId, order_description: "Streamfeet wallet top-up",
    ipn_callback_url: `${site}/api/nowpayments/webhook`, success_url: `${site}/wallet?crypto=sent`, cancel_url: `${site}/wallet?crypto=cancelled`,
  }) });
  if (!j.invoice_url) throw new Error("NOWPayments didn't return a payment page");
  return j.invoice_url;
}

const sorted = (v: any): any => Array.isArray(v) ? v.map(sorted)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;

/** HMAC-SHA512 of the body with its keys sorted, as NOWPayments documents. */
export function validIpn(body: unknown, signature: string | null) {
  if (!signature || !process.env.NOWPAYMENTS_IPN_SECRET) return false;
  const want = Buffer.from(createHmac("sha512", process.env.NOWPAYMENTS_IPN_SECRET).update(JSON.stringify(sorted(body))).digest("hex"));
  const got = Buffer.from(signature.toLowerCase());
  return want.length === got.length && timingSafeEqual(want, got);
}

export type CryptoPayment = { id: string; status: string; orderId: string; priceCents: number; currency: string; parentId: string | null };

/** The payment as NOWPayments sees it now. Webhooks can arrive late or out of order, so this is what counts. */
export async function getCryptoPayment(id: string): Promise<CryptoPayment> {
  const p = await np(`/v1/payment/${encodeURIComponent(id)}`);
  return { id: String(p.payment_id), status: String(p.payment_status).toLowerCase(), orderId: String(p.order_id ?? ""),
    priceCents: Math.round(Number(p.price_amount) * 100), currency: String(p.price_currency ?? "").toLowerCase(),
    parentId: p.parent_payment_id ? String(p.parent_payment_id) : null };
}
