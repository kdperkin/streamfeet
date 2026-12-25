import { CONSENT_KEYS, CONSENT_VERSION, consentText } from "./consent";
import type { Model, Photo, Share, Stream } from "./types";

const h = (n: number) => new Date(Date.now() - n * 3600_000).toISOString();
const plusDays = (iso: string, d: number) => new Date(new Date(iso).getTime() + d * 86400_000).toISOString();

// MOCKUP PROFILES: every creator below is fictional (invented names, handles and bios) for demo and
// testing only. They use initials avatars, never photos of real people. Each is flagged mockup: true and
// shows a "Mockup" tag in the app. Remove before launch.
export const demoModels: Model[] = [
  { id: "m1", handle: "rosiesoles", displayName: "Rosie", bio: "Pedicure Sundays 💅 custom requests open", avatarHue: 340, verified: true, mockup: true },
  { id: "m2", handle: "archqueen", displayName: "Arch Queen", bio: "High arches, higher standards 👑", avatarHue: 270, verified: true, mockup: true },
  { id: "m3", handle: "sandysteps", displayName: "Sandy", bio: "Beach toes all year 🌊", avatarHue: 190, verified: true, mockup: true },
  { id: "m4", handle: "velvetheels", displayName: "Velvet", bio: "Heels, nylons, and good vibes", avatarHue: 20, verified: true, mockup: true },
  { id: "m5", handle: "mayalynn.toes", displayName: "Maya Lynn", bio: "Nurse by day, nail art by night 🎨 new set every Friday", avatarHue: 160, verified: true, mockup: true },
  { id: "m6", handle: "jadesoleful", displayName: "Jade", bio: "Size 7 · yoga toes · soft soles 🧘‍♀️ DMs open for customs", avatarHue: 120, verified: true, mockup: true },
  { id: "m7", handle: "brielle_barefoot", displayName: "Brielle", bio: "Barefoot hikes + sandal season all year ☀️", avatarHue: 45, verified: true, mockup: true },
  { id: "m8", handle: "ninanylons", displayName: "Nina", bio: "Nylons, boots and cozy socks. Lives Tue + Thu 9pm ET", avatarHue: 300, verified: true, mockup: true },
  { id: "m9", handle: "kaylapedi", displayName: "Kayla", bio: "Licensed nail tech 💅 pedicure tutorials + polish swatches", avatarHue: 0, verified: true, mockup: true },
  { id: "m10", handle: "luna.arches", displayName: "Luna", bio: "Dancer 🩰 pointe-ready arches, ankle bracelets, gold rings", avatarHue: 230, verified: false, mockup: true },
];

export const demoPhotos: Photo[] = [
  { id: "p1", modelId: "m1", caption: "Fresh red polish 🍒 #redpolish #pedicure", priceCents: 800, likes: 1204, hue: 350 },
  { id: "p2", modelId: "m2", caption: "Golden hour arches ✨ #arches #goldenhour", priceCents: 1500, likes: 3381, hue: 40 },
  { id: "p3", modelId: "m3", caption: "Sand between my toes #beachtoes", priceCents: 600, likes: 902, hue: 195 },
  { id: "p4", modelId: "m4", caption: "New heels, who dis #heels", priceCents: 2000, likes: 4410, hue: 15 },
  { id: "p5", modelId: "m1", caption: "Soft soles set (5 pics) #softsoles", priceCents: 2500, likes: 2210, hue: 320 },
  { id: "p6", modelId: "m2", caption: "Lavender toes 💜 #pedicure #arches", priceCents: 900, likes: 1555, hue: 275 },
  { id: "p7", modelId: "m5", caption: "Friday nail art: cherry blossoms 🌸 #nailart #pedicure", priceCents: 1000, likes: 2675, hue: 150 },
  { id: "p8", modelId: "m6", caption: "Post-yoga stretch set (4 pics) #yogatoes #softsoles", priceCents: 1800, likes: 1932, hue: 110 },
  { id: "p9", modelId: "m7", caption: "Trail to the lake, sandals off #barefoot", priceCents: 700, likes: 845, hue: 40 },
  { id: "p10", modelId: "m8", caption: "Black nylons + knee boots 🖤 #nylons #heels", priceCents: 1500, likes: 3120, hue: 290 },
  { id: "p11", modelId: "m9", caption: "Swatch day: 5 fall shades #nailart #polishswatch", priceCents: 800, likes: 1410, hue: 10 },
  { id: "p12", modelId: "m5", caption: "Glitter french tips ✨ #nailart #frenchtips", priceCents: 1200, likes: 2088, hue: 170 },
  { id: "p13", modelId: "m10", caption: "Pointe practice arches 🩰 #arches", priceCents: 1400, likes: 990, hue: 225 },
];

/** Shares and shout-outs between mockup creators, for demo mode only (never on the live site). */
export function demoShares(): Share[] {
  const m = (id: string) => demoModels.find((x) => x.id === id)!;
  return [
    { id: "sh1", note: "Her arches are unreal. Go follow! 💕", at: h(2), by: m("m1"), target: m("m2"), photo: demoPhotos[1] },
    { id: "sh2", note: "Best nail tech I know. Watch her live tonight 💅", at: h(6), by: m("m5"), target: m("m9") },
    { id: "sh3", note: "Obsessed with this set", at: h(20), by: m("m2"), target: m("m1"), photo: demoPhotos[0] },
  ];
}

const ended1 = h(30), ended2 = h(24 * 5), ended3 = h(24 * 6.5);
export const demoStreams: Stream[] = [
  { id: "s1", modelId: "m2", title: "Pedicure + chat 💅", status: "live", startedAt: h(0.4), likes: 18234, viewers: 412, hue: 280, access: "free" },
  { id: "s2", modelId: "m4", title: "Trying on heels haul (VIP)", status: "live", startedAt: h(0.1), likes: 5120, viewers: 133, hue: 10, access: "paid", priceCents: 500 },
  { id: "s3", modelId: "m1", title: "Sunday spa night", status: "ready", startedAt: h(31), endedAt: ended1, expiresAt: plusDays(ended1, 7), likes: 9800, viewers: 0, hue: 330, access: "free" },
  { id: "s4", modelId: "m1", title: "Q&A + polish picks", status: "ready", startedAt: h(24 * 5 + 1), endedAt: ended2, expiresAt: plusDays(ended2, 7), likes: 4300, viewers: 0, hue: 0, access: "free" },
  { id: "s6", modelId: "m9", title: "Live pedicure tutorial 💅", status: "live", startedAt: h(0.7), likes: 7420, viewers: 268, hue: 5, access: "free" },
  { id: "s7", modelId: "m8", title: "Boots try-on (VIP)", status: "ready", startedAt: h(49), endedAt: h(48), expiresAt: plusDays(h(48), 7), likes: 3900, viewers: 0, hue: 295, access: "paid", priceCents: 800 },
  { id: "s5", modelId: "m3", title: "Beach day live 🌊", status: "ready", startedAt: h(24 * 6.5 + 1), endedAt: ended3, expiresAt: plusDays(ended3, 7), likes: 2100, viewers: 0, hue: 190, access: "free" },
];

/** Sample wallet for demo mode: the demo user is a model who also tips other models. */
export function demoWallet() {
  const d = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();
  return {
    role: "model",
    balanceCents: 3200,
    txns: [
      { kind: "gift", amount_cents: -300, note: "Gift: Nail Polish", created_at: d(0.2) },
      { kind: "gift", amount_cents: -1000, note: "Gift: Heels", created_at: d(1) },
      { kind: "topup", amount_cents: 2500, note: "Wallet top-up", created_at: d(1.1) },
      { kind: "topup", amount_cents: 2000, note: "Wallet top-up", created_at: d(6) },
    ],
    earnings: { pending_cents: 18640, available_cents: 42480, in_payout_cents: 0, paid_cents: 125600 },
    payouts: [
      { amount_cents: 64000, method: "paxum", status: "paid", created_at: d(9), paid_at: d(8) },
      { amount_cents: 61600, method: "paxum", status: "paid", created_at: d(16), paid_at: d(15) },
    ],
    payoutMethod: "paxum",
  };
}

/** Sample inbox for demo mode (signed in as Rosie, a creator). */
export const demoFans = [
  { id: "f1", handle: "toefan22", displayName: "toefan22", avatarHue: 210 },
  { id: "f2", handle: "solemate", displayName: "Sole Mate", avatarHue: 150 },
  { id: "f3", handle: "archlover", displayName: "archlover", avatarHue: 45 },
];
export function demoThreads() {
  const m = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
  return [
    { id: "c1", other: demoFans[0], messages: [
      { id: "1", mine: false, body: "Loved the spa live last night!", at: m(190) },
      { id: "2", mine: true, body: "Thank you babe 💅 replay is up for a week", at: m(185) },
      { id: "3", mine: false, body: "Do you take custom requests? Red polish + heels?", at: m(4) } ] },
    { id: "c2", other: demoFans[1], messages: [
      { id: "1", mine: false, body: "When's your next paid live?", at: m(60 * 26) },
      { id: "2", mine: true, body: "Sunday 8pm ET, $5 to join 🌹", at: m(60 * 25) } ] },
    { id: "c3", other: demoFans[2], messages: [
      { id: "1", mine: false, body: "Just unlocked the soft soles set 😍", at: m(60 * 50) } ] },
    { id: "c4", other: { id: "m2", handle: "archqueen", displayName: "Arch Queen", avatarHue: 270, creator: true }, messages: [
      { id: "1", mine: false, body: "Want to do a live together next week?", at: m(60 * 5) } ] },
  ];
}

/** Sample signed creator agreements for the CEO dashboard in demo mode (mockup creators only). */
export function demoConsents() {
  const d = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();
  const base = { form_version: CONSENT_VERSION, form_text: consentText(), form_sha256: "demo", all_accepted: true,
    checkboxes: Object.fromEntries(CONSENT_KEYS.map((k) => [k, true])) };
  return [
    { ...base, id: "cs3", user_id: "m10", handle: "luna.arches", signature_name: "Luna Mockup", signed_at: d(0.3), ip_address: "203.0.113.24", user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)" },
    { ...base, id: "cs2", user_id: "m9", handle: "kaylapedi", signature_name: "Kayla Mockup", signed_at: d(3), ip_address: "198.51.100.7", user_agent: "Mozilla/5.0 (Linux; Android 15)" },
    { ...base, id: "cs1", user_id: "m1", handle: "rosiesoles", signature_name: "Rosie Mockup", signed_at: d(21), ip_address: "192.0.2.55", user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" },
  ];
}

/** Creator plan shown in demo mode (no keys). */
export const DEMO_PLAN: import("./types").CreatorPlan = { pro: false, posts: 17, bytes: 212_000_000, maxPosts: 20, maxBytes: 250_000_000, liveSeconds: 6300, maxLiveSeconds: 10800, proMaxLiveSeconds: 36000,
  proPriceCents: 499, proMaxPosts: null, proMaxBytes: 5_000_000_000, provider: null, status: null, periodEnd: null };
