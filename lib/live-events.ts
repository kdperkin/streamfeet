// Messages sent over the LiveKit data channel so likes/gifts show instantly for everyone in the room.
export type LiveEvent =
  | { t: "like"; n: number; from: string }
  | { t: "gift"; gift: string; emoji: string; from: string };

export const enc = (e: LiveEvent) => new TextEncoder().encode(JSON.stringify(e));
export const dec = (b: Uint8Array): LiveEvent | null => {
  try { return JSON.parse(new TextDecoder().decode(b)); } catch { return null; }
};
