import type { CeoId } from "./ceo-session";
import { rows } from "./platform-earnings";
import { listSignups } from "./signups";

export type TrackedModel = {
  id: string; handle: string; email: string; joined: string; lastLogin: string | null;
  link: string | null; mine: boolean;
  step: string; stage: "setup" | "review" | "ready" | "active" | "banned";
  posts: number; waiting: number; lives: number; liveId: string | null; followers: number;
  earned: number; earned30: number; lastActive: string | null;
};

/** Where a model is, and what has to happen next. */
function step(s: { banned: boolean; consent_signed: boolean; id_status: string | null }, hasPosted: boolean): Pick<TrackedModel, "step" | "stage"> {
  if (s.banned) return { stage: "banned", step: "Banned" };
  if (!s.consent_signed) return { stage: "setup", step: "Needs to sign the agreement" };
  if (s.id_status === "pending") return { stage: "review", step: "ID waiting for your review" };
  if (s.id_status === "rejected") return { stage: "setup", step: "ID rejected, needs to send it again" };
  if (s.id_status !== "verified") return { stage: "setup", step: "Needs to send ID" };
  return hasPosted ? { stage: "active", step: "Active" } : { stage: "ready", step: "Verified, hasn't posted yet" };
}

/** Every model with their progress and numbers, newest first. Returns null if the visitor isn't a CEO or admin. */
export async function trackModels(me: CeoId): Promise<{ models: TrackedModel[]; unfinished: number } | null> {
  const signups = await listSignups();
  if (!signups) return null;
  const [refs, links, photos, streams, follows, earnings] = await Promise.all([
    rows("affiliate_referrals", "person, code", ["person"]),
    rows("affiliate_links", "code, ceo_login", ["code"]),
    rows("photos", "model_id, status, created_at", ["id"]),
    rows("streams", "id, model_id, status, started_at", ["id"]),
    rows("follows", "creator_id", ["creator_id", "follower_id"]),
    rows("earnings", "model_id, amount_cents, created_at", ["id"]),
  ]);
  const group = (r: any[], key: string) => {
    const m = new Map<string, any[]>();
    for (const x of r) (m.get(x[key]) ?? m.set(x[key], []).get(x[key])!).push(x);
    return (id: string) => m.get(id) ?? [];
  };
  const [photosOf, streamsOf, followsOf, earningsOf] = [group(photos, "model_id"), group(streams, "model_id"), group(follows, "creator_id"), group(earnings, "model_id")];
  const codeOf = new Map<string, string>(refs.map((r) => [r.person, r.code]));
  const myCodes = new Set<string>(links.filter((l) => l.ceo_login === me).map((l) => l.code));
  const isMine = (id: string) => myCodes.has(codeOf.get(id) ?? "");
  const since = Date.now() - 30 * 86400_000;
  const sum = (r: any[]) => r.reduce((a, x) => a + x.amount_cents, 0);

  const models = signups.filter((s) => s.role === "model").map((s): TrackedModel => {
    const p = photosOf(s.id).filter((x) => x.status !== "removed"), l = streamsOf(s.id), e = earningsOf(s.id);
    const posts = p.filter((x) => x.status === "approved").length;
    return {
      id: s.id, handle: s.handle ?? "", email: s.email, joined: s.signed_up_at, lastLogin: s.last_sign_in_at,
      link: codeOf.get(s.id) ?? null, mine: isMine(s.id),
      ...step(s, p.length + l.length > 0),
      posts, waiting: p.filter((x) => x.status === "pending_review").length,
      lives: l.length, liveId: l.find((x) => x.status === "live")?.id ?? null, followers: followsOf(s.id).length,
      earned: sum(e), earned30: sum(e.filter((x) => Date.parse(x.created_at) >= since)),
      lastActive: [...p.map((x) => x.created_at), ...l.map((x) => x.started_at)].sort().at(-1) ?? null,
    };
  });
  return { models, unfinished: signups.filter((s) => !s.onboarded && isMine(s.id)).length };
}
