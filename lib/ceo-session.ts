/**
 * CEO dashboard login (2026-12-19): username + password from Vercel env CEO_USERNAME / CEO_PASSWORD.
 * A second person can have their own login with the same access: CEO2_USERNAME / CEO2_PASSWORD (optional).
 * No Supabase account needed. A signed cookie lasts 12 hours; changing or removing a login signs out only that person.
 * Works in proxy.ts and in server code (Web Crypto only).
 */
export const CEO_COOKIE = "sf_ceo";
const TTL_MS = 12 * 3600 * 1000;
/** Stand-in "who did it" id for records made while logged in with the CEO password only. */
export const CEO_ACTOR_ID = "00000000-0000-0000-0000-00000000ce00";

export const ceoLoginConfigured = () => !!(process.env.CEO_USERNAME && process.env.CEO_PASSWORD);

type CeoAccount = { username: string; password: string };
/** Everyone who may sign in. Each cookie is signed with its own login, so one can be removed without touching the other. */
function ceoAccounts(): CeoAccount[] {
  return [[process.env.CEO_USERNAME, process.env.CEO_PASSWORD], [process.env.CEO2_USERNAME, process.env.CEO2_PASSWORD]]
    .flatMap(([username, password]) => (username && password ? [{ username, password }] : []));
}

async function hmac(account: CeoAccount, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${account.username}:${account.password}`),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compare without stopping at the first wrong character. */
export function same(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** The account that matches this username and password, or null. */
export function findCeoAccount(user: string, pass: string): CeoAccount | null {
  if (!ceoLoginConfigured()) return null;
  return ceoAccounts().find((a) => same(user.trim().toLowerCase(), a.username.trim().toLowerCase()) && same(pass, a.password)) ?? null;
}

export async function makeCeoToken(account: CeoAccount) {
  const exp = String(Date.now() + TTL_MS);
  return { value: `${exp}.${await hmac(account, exp)}`, maxAge: TTL_MS / 1000 };
}

export async function verifyCeoToken(token?: string | null) {
  if (!token || !ceoLoginConfigured()) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  for (const a of ceoAccounts()) if (same(sig, await hmac(a, exp))) return true;
  return false;
}
