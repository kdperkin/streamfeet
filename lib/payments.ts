// CCBill FlexForms (adult-friendly processor). Docs:
//   https://ccbill.com/doc/dynamic-pricing-flexforms   https://ccbill.com/doc/formdigest-value
//   https://ccbill.com/doc/webhooks-user-guide
// CCBill pays the platform. Each model's share is written to the `earnings` ledger and paid out
// on a schedule (see app/api/payout-details + README "Paying models").
import { createHash } from "node:crypto";

export const paymentsEnabled = () =>
  !!(process.env.CCBILL_ACCOUNT && process.env.CCBILL_SUBACCOUNT && process.env.CCBILL_FLEXFORM_ID && process.env.CCBILL_SALT);

const USD = "840";

/** One-time (non-recurring) charge link. Extra fields come back on the webhook as X- pass-through values. */
export function ccbillCheckoutUrl(priceCents: number, pass: Record<string, string>) {
  const price = (priceCents / 100).toFixed(2);
  const period = process.env.CCBILL_INITIAL_PERIOD ?? "2"; // days; CCBill requires a period even for one-off sales
  const digest = createHash("md5").update(`${price}${period}${USD}${process.env.CCBILL_SALT}`).digest("hex");
  const q = new URLSearchParams({
    clientAccnum: process.env.CCBILL_ACCOUNT!, clientSubacc: process.env.CCBILL_SUBACCOUNT!,
    initialPrice: price, initialPeriod: period, currencyCode: USD, formDigest: digest,
  });
  for (const [k, v] of Object.entries(pass)) q.set(`X-${k}`, v);
  return `https://api.ccbill.com/wap-frontflex/flexforms/${process.env.CCBILL_FLEXFORM_ID}?${q}`;
}

/** Monthly subscription link (Creator Pro). CCBill re-bills every 30 days until cancelled (99 = no end). */
export function ccbillSubscribeUrl(priceCents: number, pass: Record<string, string>) {
  const price = (priceCents / 100).toFixed(2), period = "30", rebills = "99";
  const digest = createHash("md5").update(`${price}${period}${price}${period}${rebills}${USD}${process.env.CCBILL_SALT}`).digest("hex");
  const q = new URLSearchParams({
    clientAccnum: process.env.CCBILL_ACCOUNT!, clientSubacc: process.env.CCBILL_SUBACCOUNT!,
    initialPrice: price, initialPeriod: period, recurringPrice: price, recurringPeriod: period, numRebills: rebills,
    currencyCode: USD, formDigest: digest,
  });
  for (const [k, v] of Object.entries(pass)) q.set(`X-${k}`, v);
  return `https://api.ccbill.com/wap-frontflex/flexforms/${process.env.CCBILL_FLEXFORM_ID}?${q}`;
}

/** What CCBill actually billed, in cents. Never use the X- values for money: a buyer can edit them in the checkout link. */
export function ccbillPaidCents(body: Record<string, string>) {
  const cents = Math.round(Number(body.subscriptionInitialPrice ?? body.billedInitialPrice) * 100);
  return Number.isFinite(cents) && cents > 0 ? cents : 0;
}

/** CCBill documents IP allowlisting (no signature) for webhooks. */
const RANGES = ["64.38.212.", "64.38.215.", "64.38.240.", "64.38.241."];
export function fromCcbill(req: Request) {
  if (process.env.CCBILL_SKIP_IP_CHECK === "true") return true; // local testing only
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  return RANGES.some((r) => ip.startsWith(r));
}
