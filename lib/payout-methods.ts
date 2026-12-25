/** Ways a creator can be paid. Shared by settings, onboarding, wallet and the server. */
export const PAYOUT_METHODS: Record<string, { label: string; placeholder: string }> = {
  paypal: { label: "PayPal", placeholder: "Your PayPal email" },
  paxum: { label: "Paxum", placeholder: "Your Paxum account email" },
  ach: { label: "US bank (ACH)", placeholder: "Routing + account number" },
  bank_wire: { label: "Bank wire", placeholder: "Routing + account number" },
  crypto_usdc: { label: "USDC wallet", placeholder: "USDC wallet address" },
};
export const payoutLabel = (m?: string | null) => (m && PAYOUT_METHODS[m]?.label) || m || "";
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
