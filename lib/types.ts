export type Model = {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarHue: number;
  avatarUrl?: string | null;
  verified: boolean;
  mockup?: boolean;     // fictional demo/test profile, never a real person
};

export type Photo = {
  id: string;
  modelId: string;
  caption: string;
  priceCents: number;
  likes: number;
  hue: number;          // demo placeholder art
  previewUrl?: string;  // real blurred preview (unblurred when free)
  mediaType?: "photo" | "video";
  liked?: boolean;      // by the person looking
  mentions?: string[];  // handles of the creators tagged in the caption
  sharedBy?: { handle: string; note: string }; // another creator put this post on their page
  sample?: boolean;     // mockup post shown on the live site: not for sale, no real likes
};

export type Stream = {
  id: string;
  modelId: string;
  title: string;
  status: "live" | "processing" | "ready" | "expired" | "removed";
  startedAt: string;
  endedAt?: string;
  expiresAt?: string;
  likes: number;
  viewers?: number; // live viewer count; undefined when we have no real number
  access: "free" | "paid";
  priceCents?: number;
  hue: number;
  replayUrl?: string;
};

/** One live with its numbers, from my_lives() in migration 0017. */
export type LiveStats = {
  id: string; title: string; status: Stream["status"]; started_at: string; seconds: number; access: "free" | "paid"; price_cents: number | null;
  likes: number; viewers: number; peak_viewers: number; comments: number; new_followers: number; gifts_cents: number; gifters: number; tickets: number;
};

/** A creator's plan and usage, from my_creator_plan() in migration 0011. */
export type CreatorPlan = {
  pro: boolean; posts: number; bytes: number;
  maxPosts: number | null; maxBytes: number;              // null = no limit
  liveSeconds?: number; maxLiveSeconds?: number; proMaxLiveSeconds?: number; // saved lives; missing until migration 0017 is applied
  proPriceCents: number; proMaxPosts: number | null; proMaxBytes: number;
  provider: "ccbill" | "paypal" | null; status: "active" | "cancelled" | "revoked" | null; periodEnd: string | null;
};

/** A creator sharing another creator's post, or shouting them out (no photo). Migration 0018. */
export type Share = { id: string; note: string; at: string; by: Model; target: Model; photo?: Photo };
export type Tag = { tag: string; posts: number }; // posts 0 = only sample posts use it

export type FeedItem =
  | { kind: "photo"; photo: Photo; model: Model }
  | { kind: "live"; stream: Stream; model: Model };

export type Gift = { id: string; name: string; priceCents: number };

/** Live gifts, cheapest first. Art: public/gifts/<id>.svg. Prices charged come from gift_catalog (migration 0015): keep both in step. */
export const GIFTS: Gift[] = [
  { id: "rose", name: "Rose", priceCents: 100 },
  { id: "polish", name: "Nail Polish", priceCents: 300 },
  { id: "toering", name: "Toe Ring", priceCents: 500 },
  { id: "heels", name: "Heels", priceCents: 1000 },
  { id: "anklet", name: "Charm Anklet", priceCents: 1500 },
  { id: "crown", name: "Crown", priceCents: 2500 },
  { id: "champagne", name: "Champagne", priceCents: 5000 },
  { id: "diamond", name: "Diamond", priceCents: 10000 },
  { id: "handbag", name: "Designer Bag", priceCents: 15000 },
  { id: "sportscar", name: "Sports Car", priceCents: 25000 },
  { id: "yacht", name: "Yacht", priceCents: 35000 },
  { id: "jet", name: "Private Jet", priceCents: 50000 },
];
/** Gifts from this price up also play big in the middle of the live. */
export const BIG_GIFT_CENTS = 10000;

export const money = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
