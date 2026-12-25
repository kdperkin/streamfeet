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

/** The creator's choices for this live, kept as the LiveKit room's metadata. Gone when the live ends. */
export type RoomState = { commentsOff: boolean; muted: string[] };
export function parseRoomState(meta?: string | null): RoomState {
  try {
    const j = JSON.parse(meta || "{}");
    return { commentsOff: !!j.commentsOff, muted: Array.isArray(j.muted) ? j.muted : [] };
  } catch { return { commentsOff: false, muted: [] }; }
}

export const COMMENT_MAX = 150;
