// PayPal Orders v2 (redirect checkout, no client-side SDK needed). Docs:
//   https://developer.paypal.com/docs/api/orders/v2/
//   https://developer.paypal.com/api/rest/webhooks/  (verify-webhook-signature)
// Keys come ONLY from env vars (set by hand in Vercel). Nothing here is ever sent to the browser.
// PAYPAL_MODE=sandbox (default) or live.
import { config } from "@/lib/config";

export type PayPalKind = "topup" | "photo" | "ticket";
export type PayPalItem = { kind: PayPalKind; userId: string; ref: string; cents: number };

export const paypalEnabled = () => !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
export const paypalMode = () => (process.env.PAYPAL_MODE === "live" ? "live" : "sandbox");
export const paypalApi = () => (paypalMode() === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

let cached: { token: string; exp: number } | null = null;
async function accessToken() {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const basic = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const r = await fetch(`${paypalApi()}/v1/oauth2/token`, {
    method: "POST", cache: "no-store",
    headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error(`PayPal auth failed (${r.status})`);
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + Number(j.expires_in ?? 300) * 1000 };
  return cached.token;
}

export async function pp(path: string, init: RequestInit & { idem?: string } = {}) {
  const headers: Record<string, string> = { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" };
  if (init.idem) headers["PayPal-Request-Id"] = init.idem; // makes retries safe
  const r = await fetch(`${paypalApi()}${path}`, { ...init, cache: "no-store", headers });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, body: j as any };
}

/** custom_id travels with the order and comes back on capture + webhooks (max 127 chars). */
export const encodeItem = (i: PayPalItem) => [i.kind, i.userId, i.ref, i.cents].join("|");
export function decodeItem(s: string | undefined | null): PayPalItem | null {
  const [kind, userId, ref, cents] = (s ?? "").split("|");
  if (!["topup", "photo", "ticket"].includes(kind) || !userId || !ref || !Number(cents)) return null;
  return { kind: kind as PayPalKind, userId, ref, cents: Number(cents) };
}

const LABEL: Record<PayPalKind, string> = { topup: "Streamfeet wallet top-up", photo: "Streamfeet photo unlock", ticket: "Streamfeet paid live ticket" };

/** Creates an order and returns the PayPal approval URL to send the fan to. */
export async function createPayPalOrder(item: PayPalItem, back: string) {
  const site = config.siteUrl.replace(/\/$/, "");
  const { ok, body } = await pp("/v2/checkout/orders", {
    method: "POST", idem: crypto.randomUUID(),
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{
        custom_id: encodeItem(item),
        description: LABEL[item.kind],
        amount: { currency_code: "USD", value: (item.cents / 100).toFixed(2) },
      }],
      payment_source: { paypal: { experience_context: {
        brand_name: "Streamfeet", shipping_preference: "NO_SHIPPING", user_action: "PAY_NOW",
        return_url: `${site}/api/paypal/return?back=${encodeURIComponent(back)}`,
        cancel_url: `${site}${back}${back.includes("?") ? "&" : "?"}paypal=cancelled`,
      } } },
    }),
  });
  const url = body?.links?.find((l: any) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!ok || !url) throw new Error("Couldn't start PayPal checkout");
  return url as string;
}

export type Capture = { captureId: string; item: PayPalItem | null; cents: number; currency: string; status: string };

function readCapture(order: any): Capture | null {
  const unit = order?.purchase_units?.[0];
  const cap = unit?.payments?.captures?.[0];
  if (!cap) return null;
  return {
    captureId: cap.id, status: cap.status, currency: cap.amount?.currency_code,
    cents: Math.round(Number(cap.amount?.value) * 100),
    item: decodeItem(cap.custom_id ?? unit?.custom_id),
  };
}

/** Captures an approved order. Safe to call twice: an already-captured order returns its existing capture. */
export async function capturePayPalOrder(orderId: string): Promise<Capture | null> {
  if (!/^[A-Z0-9]{5,40}$/i.test(orderId)) return null;
  const res = await pp(`/v2/checkout/orders/${orderId}/capture`, { method: "POST", idem: `cap-${orderId}`, body: "{}" });
  if (res.ok) return readCapture(res.body);
  if (res.body?.details?.some((d: any) => d.issue === "ORDER_ALREADY_CAPTURED")) {
    const again = await pp(`/v2/checkout/orders/${orderId}`, { method: "GET" });
    return again.ok ? readCapture(again.body) : null;
  }
  return null;
}

/** Checks a webhook really came from PayPal (needs PAYPAL_WEBHOOK_ID from the PayPal developer dashboard). */
export async function verifyPayPalWebhook(req: Request, event: unknown) {
  const id = process.env.PAYPAL_WEBHOOK_ID;
  if (!id) return false;
  const h = (k: string) => req.headers.get(k) ?? "";
  const { ok, body } = await pp("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: JSON.stringify({
      auth_algo: h("paypal-auth-algo"), cert_url: h("paypal-cert-url"), transmission_id: h("paypal-transmission-id"),
      transmission_sig: h("paypal-transmission-sig"), transmission_time: h("paypal-transmission-time"),
      webhook_id: id, webhook_event: event,
    }),
  });
  return ok && body?.verification_status === "SUCCESS";
}

/** Prefix keeps PayPal ids apart from CCBill ids in the shared ledger. */
export const paypalRef = (captureId: string) => `paypal:${captureId}`;

// ---------- Creator Pro subscriptions (Subscriptions v1) ----------
//   https://developer.paypal.com/api/subscriptions/v1

/** Creates the product + monthly plan PayPal needs before anyone can subscribe. Returns the plan id. */
export async function createPayPalPlan(cents: number): Promise<string> {
  const product = await pp("/v1/catalogs/products", { method: "POST", idem: `creator-pro-product-${paypalMode()}`,
    body: JSON.stringify({ name: "Streamfeet Creator Pro", type: "SERVICE", description: "More posts and storage for creators" }) });
  if (!product.ok || !product.body?.id) throw new Error(`PayPal product failed (${product.status})`);
  const plan = await pp("/v1/billing/plans", { method: "POST", idem: `creator-pro-plan-${paypalMode()}-${cents}`, body: JSON.stringify({
    product_id: product.body.id, name: "Creator Pro monthly", status: "ACTIVE",
    billing_cycles: [{ frequency: { interval_unit: "MONTH", interval_count: 1 }, tenure_type: "REGULAR", sequence: 1, total_cycles: 0,
      pricing_scheme: { fixed_price: { currency_code: "USD", value: (cents / 100).toFixed(2) } } }],
    payment_preferences: { auto_bill_outstanding: false, payment_failure_threshold: 1 },
  }) });
  if (!plan.ok || !plan.body?.id) throw new Error(`PayPal plan failed (${plan.status})`);
  return plan.body.id;
}

/** Starts a subscription and returns the PayPal approval URL. */
export async function createPayPalSubscription(planId: string, userId: string, cents: number): Promise<string> {
  const site = config.siteUrl.replace(/\/$/, "");
  const { ok, status, body } = await pp("/v1/billing/subscriptions", { method: "POST", idem: crypto.randomUUID(), body: JSON.stringify({
    plan_id: planId, custom_id: `pro|${userId}|${cents}`,
    application_context: { brand_name: "Streamfeet", shipping_preference: "NO_SHIPPING", user_action: "SUBSCRIBE_NOW",
      payment_method: { payer_selected: "PAYPAL", payee_preferred: "IMMEDIATE_PAYMENT_REQUIRED" },
      return_url: `${site}/api/creator-pro/return`, cancel_url: `${site}/creator-pro?paypal=cancelled` },
  }) });
  const url = body?.links?.find((l: any) => l.rel === "approve")?.href;
  if (!ok || !url) throw new Error(`PayPal subscription failed (${status})`);
  return url;
}

const subId = (id: string) => /^I-[A-Z0-9]{5,30}$/i.test(id);

export async function getPayPalSubscription(id: string) {
  if (!subId(id)) return null;
  const { ok, status, body } = await pp(`/v1/billing/subscriptions/${id}`, { method: "GET" });
  if (status === 404) return null;
  if (!ok) throw new Error(`PayPal subscription lookup failed (${status})`);
  const [kind, userId, cents] = String(body.custom_id ?? "").split("|");
  const next = body.billing_info?.next_billing_time;
  return { status: String(body.status), userId: kind === "pro" ? userId : null, cents: Number(cents) || 0, nextBilling: next ? new Date(next) : null };
}

/** True once PayPal will not bill again. */
export async function cancelPayPalSubscription(id: string): Promise<boolean> {
  if (!subId(id)) return false;
  const { ok } = await pp(`/v1/billing/subscriptions/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason: "Cancelled in Streamfeet" }) });
  if (ok) return true;
  const now = await getPayPalSubscription(id);
  return !!now && ["CANCELLED", "EXPIRED"].includes(now.status);
}

/** Which subscription a refunded monthly payment belonged to. */
export async function subscriptionOfSale(saleId: string): Promise<string | null> {
  if (!/^[A-Z0-9]{5,40}$/i.test(saleId)) return null;
  const { ok, body } = await pp(`/v1/payments/sale/${saleId}`, { method: "GET" });
  return ok ? body.billing_agreement_id ?? null : null;
}
