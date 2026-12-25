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

/** A creator's plan and usage, from my_creator_plan() in migration 0011. */
export type CreatorPlan = {
  pro: boolean; posts: number; bytes: number;
  maxPosts: number | null; maxBytes: number;              // null = no limit
  proPriceCents: number; proMaxPosts: number | null; proMaxBytes: number;
  provider: "ccbill" | "paypal" | null; status: "active" | "cancelled" | "revoked" | null; periodEnd: string | null;
};

export type FeedItem =
  | { kind: "photo"; photo: Photo; model: Model }
  | { kind: "live"; stream: Stream; model: Model };

export type Gift = { id: string; name: string; emoji: string; priceCents: number };

export const GIFTS: Gift[] = [
  { id: "rose", name: "Rose", emoji: "🌹", priceCents: 100 },
  { id: "polish", name: "Nail Polish", emoji: "💅", priceCents: 300 },
  { id: "heels", name: "Heels", emoji: "👠", priceCents: 1000 },
  { id: "crown", name: "Crown", emoji: "👑", priceCents: 2500 },
  { id: "diamond", name: "Diamond", emoji: "💎", priceCents: 10000 },
];

export const money = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
