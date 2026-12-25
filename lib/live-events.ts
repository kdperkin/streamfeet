import type { GiftGoal, LiveSettings } from "./live-settings";

// Messages sent over the LiveKit data channel so everyone in the room sees things at once.
// Likes come straight from viewers. Gifts and comments only count when OUR SERVER sent them (after the payment or
// the mute/block check), so nobody can fake a $500 gift or speak as someone else.
export type LiveEvent =
  | { t: "like"; n: number; from: string }
  | { t: "gift"; gift: string; from: string; fromId: string; avatar: string | null }
  | { t: "comment"; id: string; text: string; from: string; fromId: string };

export const enc = (e: LiveEvent) => new TextEncoder().encode(JSON.stringify(e));

/** `sender` is the participant LiveKit names for the message; it is empty when our server sent it. */
export function dec(b: Uint8Array, sender?: unknown): LiveEvent | null {
  try {
    const e = JSON.parse(new TextDecoder().decode(b)) as LiveEvent;
    if (e.t === "like") return { t: "like", n: Math.min(Math.max(Number(e.n) || 1, 1), 50), from: "" };
    return sender ? null : e;
  } catch { return null; }
}

/**
 * What everyone in the live needs to know, kept as the LiveKit room's metadata and gone when the live ends.
 * Every viewer can read it, so blocked words are never put here.
 */
export type RoomState = { commentsOff: boolean; followersOnly: boolean; giftsOff: boolean; goal: GiftGoal | null; muted: string[]; mods: string[] };
export const EMPTY_ROOM: RoomState = { commentsOff: false, followersOnly: false, giftsOff: false, goal: null, muted: [], mods: [] };
export function parseRoomState(meta?: string | null): RoomState {
  try { return { ...EMPTY_ROOM, ...JSON.parse(meta || "{}") }; } catch { return EMPTY_ROOM; }
}
export const applySettings = (r: RoomState, s: LiveSettings): RoomState =>
  ({ ...r, commentsOff: s.whoCanComment === "none", followersOnly: s.whoCanComment === "followers", giftsOff: !s.giftsOn, goal: s.goal });

export const COMMENT_MAX = 150;
