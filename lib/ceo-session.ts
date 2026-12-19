/**
 * CEO dashboard login (2026-12-19): username + password from Vercel env CEO_USERNAME / CEO_PASSWORD.
 * No Supabase account needed. A signed cookie lasts 12 hours; changing the password logs everyone out.
 * Works in proxy.ts and in server code (Web Crypto only).
 */
export const CEO_COOKIE = "sf_ceo";
const TTL_MS = 12 * 3600 * 1000;
/** Stand-in "who did it" id for records made while logged in with the CEO password only. */
export const CEO_ACTOR_ID = "00000000-0000-0000-0000-00000000ce00";

export const ceoLoginConfigured = () => !!(process.env.CEO_USERNAME && process.env.CEO_PASSWORD);

async function hmac(msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${process.env.CEO_USERNAME}:${process.env.CEO_PASSWORD}`),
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

export function checkCeoPassword(user: string, pass: string) {
  if (!ceoLoginConfigured()) return false;
  return same(user.trim().toLowerCase(), process.env.CEO_USERNAME!.trim().toLowerCase()) && same(pass, process.env.CEO_PASSWORD!);
}

export async function makeCeoToken() {
  const exp = String(Date.now() + TTL_MS);
  return { value: `${exp}.${await hmac(exp)}`, maxAge: TTL_MS / 1000 };
}

export async function verifyCeoToken(token?: string | null) {
  if (!token || !ceoLoginConfigured()) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return same(sig, await hmac(exp));
}
