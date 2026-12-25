/** A creator's choices for their lives (table live_settings, migration 0017). Kept between lives. */
export type GiftGoal = { gift: string; count: number };
export type LiveSettings = { whoCanComment: "everyone" | "followers" | "none"; blockedWords: string[]; giftsOn: boolean; goal: GiftGoal | null };
export const DEFAULT_LIVE_SETTINGS: LiveSettings = { whoCanComment: "everyone", blockedWords: [], giftsOn: true, goal: null };
export const MAX_WORDS = 100, MAX_WORD_LENGTH = 30;

export const liveFromRow = (r: any): LiveSettings => !r ? DEFAULT_LIVE_SETTINGS : {
  whoCanComment: r.who_can_comment, blockedWords: r.blocked_words ?? [], giftsOn: r.gifts_on,
  goal: r.goal_gift && r.goal_count ? { gift: r.goal_gift, count: r.goal_count } : null };

const plain = (s: string) => ` ${s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
/** Whole words and phrases, ignoring capitals, accents and punctuation. "ass" doesn't block "class". */
export function hasBlockedWord(text: string, words: string[]) {
  const t = plain(text);
  return words.some((w) => { const p = plain(w); return p.trim() !== "" && (t.includes(p) || t.includes(`${p.trimEnd()}s `)); });
}

/** Checks what the browser sent and turns it into columns. Returns null if anything is off. */
export function liveToColumns(b: any, giftIds: string[]): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b ?? {}) as [string, any][]) {
    if (k === "whoCanComment" && ["everyone", "followers", "none"].includes(v)) out.who_can_comment = v;
    else if (k === "giftsOn" && typeof v === "boolean") out.gifts_on = v;
    else if (k === "blockedWords" && Array.isArray(v) && v.every((w) => typeof w === "string")) {
      const words = [...new Set(v.map((w: string) => w.trim().toLowerCase()).filter(Boolean))];
      if (words.length > MAX_WORDS || words.some((w) => w.length > MAX_WORD_LENGTH)) return null;
      out.blocked_words = words;
    } else if (k === "goal" && v === null) { out.goal_gift = null; out.goal_count = null; }
    else if (k === "goal" && giftIds.includes(v?.gift) && Number.isInteger(v.count) && v.count >= 1 && v.count <= 10000) { out.goal_gift = v.gift; out.goal_count = v.count; }
    else return null;
  }
  return Object.keys(out).length ? out : null;
}
