/**
 * The owner's own fan and creator accounts, opened from the CEO dashboard without logging in.
 * Logins live in Vercel env only: CEO_FAN_EMAIL / CEO_FAN_PASSWORD / CEO_CREATOR_EMAIL / CEO_CREATOR_PASSWORD.
 */
export type CeoView = "fan" | "creator";

/** Readable by the page so it can show the CEO bar. It only controls what is shown; access is checked with CEO_COOKIE. */
export const CEO_BAR_COOKIE = "sf_ceo_bar";

export function ceoViewLogin(view: CeoView) {
  const email = view === "fan" ? process.env.CEO_FAN_EMAIL : process.env.CEO_CREATOR_EMAIL;
  const password = view === "fan" ? process.env.CEO_FAN_PASSWORD : process.env.CEO_CREATOR_PASSWORD;
  return email && password ? { email, password } : null;
}

export function isCeoViewEmail(email?: string | null) {
  return !!email && [process.env.CEO_FAN_EMAIL, process.env.CEO_CREATOR_EMAIL].some((e) => e?.toLowerCase() === email.toLowerCase());
}
