"use client";
import type { PayMethods } from "@/lib/usePayMethods";

export type Provider = "ccbill" | "paypal" | "crypto";
export const PROVIDER_NAME: Record<Provider, string> = { ccbill: "CCBill", paypal: "PayPal", crypto: "NOWPayments" };
const LABEL: Record<Provider, string> = { ccbill: "💳 Card", paypal: "PayPal", crypto: "🪙 Crypto" };

/** Ways to load coins that are switched on, best first. */
export const topupProviders = (p: PayMethods): Provider[] =>
  [p.card && "ccbill", p.paypal && "paypal", p.crypto && "crypto"].filter(Boolean) as Provider[];

/** Card / PayPal / Crypto buttons. Hidden when there is nothing to choose. */
export default function PayPicker({ options, value, onPick }: { options: Provider[]; value: Provider; onPick: (p: Provider) => void }) {
  if (options.length < 2) return null;
  return (
    <div className="row" style={{ gap: 8, margin: "10px 0", justifyContent: "flex-start", flexWrap: "wrap" }}>
      {options.map((p) => (
        <button key={p} className={`cta${value === p ? "" : " ghost"}`} style={{ marginTop: 0 }} aria-pressed={value === p} onClick={() => onPick(p)}>{LABEL[p]}</button>
      ))}
    </div>
  );
}
