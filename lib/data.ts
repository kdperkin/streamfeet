// Data access. In demo mode returns sample data; otherwise reads Supabase.
import { isDemo, showMockups } from "./config";
import { demoModels, demoPhotos, demoStreams } from "./demo-data";
import type { FeedItem, Model, Photo, Stream } from "./types";
import { supabaseServer } from "./supabase/server";
import { closeDeadLives } from "./dead-lives";
import { viewerCounts } from "./livekit";

/** Everything about a person that others may see. Other profile columns are private (migration 0014), so never select("*"). */
export const PROFILE_COLS = "id, handle, display_name, bio, avatar_url, role, id_verification_status, content_consent_at, is_banned, created_at";

const hueFrom = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);

function mapModel(p: any): Model {
  return { id: p.id, handle: p.handle, displayName: p.display_name || p.handle, bio: p.bio,
    avatarHue: hueFrom(p.id), avatarUrl: p.avatar_url, verified: p.id_verification_status === "verified" };
}
function mapStream(s: any, viewers?: number): Stream {
  return { id: s.id, modelId: s.model_id, title: s.title, status: s.status, startedAt: s.started_at,
    endedAt: s.ended_at ?? undefined, access: s.access ?? "free", priceCents: s.price_cents ?? undefined, expiresAt: s.expires_at ?? undefined, likes: s.likes_count,
    viewers, hue: hueFrom(s.id) };
}
function mapPhoto(p: any, previewBase: string): Photo {
  return { id: p.id, modelId: p.model_id, caption: p.caption, priceCents: p.price_cents, likes: p.likes_count,
    hue: hueFrom(p.id), previewUrl: p.preview_path ? `${previewBase}/${p.preview_path}` : undefined, mediaType: p.media_type ?? "photo" };
}
/** Mockup creators on the live site: labelled "Mockup", no ID badge, no fake counts, nothing for sale, no fake lives. */
const liveMockupModel = (m: Model): Model => ({ ...m, verified: false, mockup: true });
const liveMockupPhoto = (p: Photo): Photo => ({ ...p, likes: 0, sample: true });
function mockupFeed(): FeedItem[] {
  if (!showMockups) return [];
  const byId = Object.fromEntries(demoModels.map((m) => [m.id, liveMockupModel(m)]));
  return demoPhotos.map((p) => ({ kind: "photo" as const, photo: liveMockupPhoto(p), model: byId[p.modelId] }));
}

const previewBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/previews`;

/** Ids of the creators this person follows. null = following isn't available (signed out, or migration 0016 not applied yet). */
export async function getFollowing(): Promise<string[] | null> {
  if (isDemo) return ["m2"];
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data, error } = await sb.from("follows").select("creator_id").eq("follower_id", user.id).order("created_at", { ascending: false }).limit(200);
  return error ? null : (data ?? []).map((f) => f.creator_id);
}

/** A creator's follower total, or null while migration 0016 isn't applied (the Follow button stays hidden). */
export async function getFollowerCount(creatorId: string): Promise<number | null> {
  if (isDemo) return 1280;
  const { data, error } = await (await supabaseServer()).rpc("follower_count", { p_creator: creatorId });
  return error || typeof data !== "number" ? null : data;
}

/** Live streams first, then newest photos — interleaved for the swipe feed. `only` = just these creators (the Following tab). */
export async function getFeed(only?: string[]): Promise<FeedItem[]> {
  if (only && !only.length) return [];
  if (isDemo && only) return (await getFeed()).filter((i) => only.includes(i.model.id));
  if (isDemo) {
    const byId = Object.fromEntries(demoModels.map((m) => [m.id, m]));
    const live = demoStreams.filter((s) => s.status === "live").map((s) => ({ kind: "live" as const, stream: s, model: byId[s.modelId] }));
    const photos = demoPhotos.map((p) => ({ kind: "photo" as const, photo: p, model: byId[p.modelId] }));
    const out: FeedItem[] = [];
    while (live.length || photos.length) {
      if (photos.length) out.push(photos.shift()!);
      if (live.length) out.push(live.shift()!);
      if (photos.length) out.push(photos.shift()!);
    }
    return out;
  }
  await closeDeadLives();
  const sb = await supabaseServer();
  let streamQ = sb.from("streams").select(`*, profiles!streams_model_id_fkey!inner(${PROFILE_COLS})`).eq("status", "live");
  let photoQ = sb.from("photos").select(`*, profiles!inner(${PROFILE_COLS})`).eq("status", "approved");
  if (only) { streamQ = streamQ.in("model_id", only); photoQ = photoQ.in("model_id", only); }
  const [{ data: streams }, { data: photos }] = await Promise.all([
    streamQ.order("started_at", { ascending: false }).limit(20),
    photoQ.order("created_at", { ascending: false }).limit(40),
  ]);
  const counts = await viewerCounts((streams ?? []).map((s: any) => s.room_name));
  const live = (streams ?? []).map((s: any) => ({ kind: "live" as const, stream: mapStream(s, counts[s.room_name]), model: mapModel(s.profiles) }));
  const ph = (photos ?? []).map((p: any) => ({ kind: "photo" as const, photo: mapPhoto(p, previewBase()), model: mapModel(p.profiles) }));
  const out: FeedItem[] = [];
  while (live.length || ph.length) {
    if (ph.length) out.push(ph.shift()!);
    if (live.length) out.push(live.shift()!);
    if (ph.length) out.push(ph.shift()!);
  }
  // Real creators always come first; mockups fill the feed after them.
  return only ? out : [...out, ...mockupFeed()];
}

export async function getProfile(handle: string): Promise<{ model: Model; photos: Photo[]; live?: Stream; replays: Stream[] } | null> {
  const now = Date.now();
  if (isDemo) {
    const model = demoModels.find((m) => m.handle === handle);
    if (!model) return null;
    const streams = demoStreams.filter((s) => s.modelId === model.id);
    return {
      model,
      photos: demoPhotos.filter((p) => p.modelId === model.id),
      live: streams.find((s) => s.status === "live"),
      replays: streams.filter((s) => s.status === "ready" && s.expiresAt && Date.parse(s.expiresAt) > now),
    };
  }
  const sb = await supabaseServer();
  const { data: p } = await sb.from("profiles").select(PROFILE_COLS).eq("handle", handle).maybeSingle();
  if (!p) {
    const mock = showMockups ? demoModels.find((m) => m.handle === handle) : undefined;
    if (!mock) return null;
    return { model: liveMockupModel(mock), photos: demoPhotos.filter((x) => x.modelId === mock.id).map(liveMockupPhoto), replays: [] };
  }
  const [{ data: photos }, { data: streams }] = await Promise.all([
    sb.from("photos").select("*").eq("model_id", p.id).eq("status", "approved").order("created_at", { ascending: false }),
    sb.from("streams").select("*").eq("model_id", p.id).in("status", ["live", "ready"]).order("started_at", { ascending: false }),
  ]);
  const st = (streams ?? []).map(mapStream);
  return {
    model: mapModel(p),
    photos: (photos ?? []).map((x: any) => mapPhoto(x, previewBase())),
    live: st.find((s) => s.status === "live"),
    // The creator's 3 most recent saved lives (older ones expire, see migration 0010)
    replays: st.filter((s) => s.status === "ready").slice(0, 3),
  };
}

export async function getStream(id: string): Promise<{ stream: Stream; model: Model } | null> {
  if (isDemo) {
    const stream = demoStreams.find((s) => s.id === id);
    if (!stream) return null;
    return { stream, model: demoModels.find((m) => m.id === stream.modelId)! };
  }
  const sb = await supabaseServer();
  const { data } = await sb.from("streams").select(`*, profiles!streams_model_id_fkey!inner(${PROFILE_COLS})`).eq("id", id).maybeSingle();
  if (!data) return null;
  const counts = data.status === "live" ? await viewerCounts([data.room_name]) : {};
  return { stream: mapStream(data, counts[data.room_name]), model: mapModel((data as any).profiles) };
}

export type SearchHit = { model: Model; liveId?: string; posts: number };

/** Creator search by name, username or bio. Real creators first (live ones on top), then the labelled mockups. */
export async function searchCreators(query: string, liveOnly = false): Promise<SearchHit[]> {
  const q = query.trim().replace(/^@+/, "").toLowerCase().slice(0, 50);
  const match = (m: Model) => !q || [m.handle, m.displayName, m.bio].some((s) => s.toLowerCase().includes(q));
  const posts = (id: string) => demoPhotos.filter((p) => p.modelId === id).length;
  if (isDemo) {
    return demoModels.filter(match)
      .map((model) => ({ model, posts: posts(model.id), liveId: demoStreams.find((s) => s.modelId === model.id && s.status === "live")?.id }))
      .filter((h) => !liveOnly || h.liveId).sort((a, b) => Number(!!b.liveId) - Number(!!a.liveId));
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("search_creators", { p_q: q, p_live_only: liveOnly });
  if (error) throw new Error(error.message);
  const real = (data ?? []).map((r: any) => ({ liveId: r.live_id ?? undefined, posts: r.posts,
    model: mapModel({ ...r, id_verification_status: "verified" }) })); // the search only returns verified creators
  const taken = new Set(real.map((h: SearchHit) => h.model.handle));
  const mock = showMockups && !liveOnly ? demoModels.filter((m) => match(m) && !taken.has(m.handle)) : [];
  return [...real, ...mock.map((m) => ({ model: liveMockupModel(m), posts: posts(m.id) }))];
}
