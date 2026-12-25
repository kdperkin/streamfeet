// Data access. In demo mode returns sample data; otherwise reads Supabase.
import { isDemo, showMockups } from "./config";
import { demoModels, demoPhotos, demoShares, demoStreams } from "./demo-data";
import type { FeedItem, Model, Photo, Share, Stream, Tag } from "./types";
import { tagsIn } from "./tags";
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

type PhotoItem = Extract<FeedItem, { kind: "photo" }>;
const PHOTO_WITH_MODEL = `*, profiles!photos_model_id_fkey!inner(${PROFILE_COLS})`;

/** Turns photo rows into feed items, with the creators tagged in them and who shared them last. Those two stay empty until migration 0018 is applied. */
async function photoItems(rows: any[], preferSharers: string[] = []): Promise<PhotoItem[]> {
  if (!rows.length) return [];
  const sb = await supabaseServer();
  const ids = rows.map((r) => r.id);
  const [{ data: tagged }, { data: shares }, { data: likes }] = await Promise.all([
    sb.from("photo_mentions").select("photo_id, p:profiles!photo_mentions_creator_id_fkey(handle)").in("photo_id", ids),
    sb.from("creator_shares").select("photo_id, creator_id, note, by:profiles!creator_shares_creator_id_fkey(handle)").in("photo_id", ids).order("created_at", { ascending: false }).limit(300),
    sb.from("likes").select("target_id").eq("target_type", "photo").in("target_id", ids), // row rules: only my own likes
  ]);
  return rows.map((r) => {
    const mine = (shares ?? []).filter((s: any) => s.photo_id === r.id && s.by) as any[];
    const s = mine.find((x) => preferSharers.includes(x.creator_id)) ?? mine[0];
    return { kind: "photo" as const, model: mapModel(r.profiles), photo: { ...mapPhoto(r, previewBase()),
      liked: !!likes?.some((l) => l.target_id === r.id),
      mentions: (tagged ?? []).filter((t: any) => t.photo_id === r.id && t.p).map((t: any) => t.p.handle),
      sharedBy: s ? { handle: s.by.handle, note: s.note } : undefined } };
  });
}

/** Approved posts, best first (ranked_posts in migration 0018; newest first until it is applied). */
async function rankedRows(tag?: string): Promise<any[]> {
  const sb = await supabaseServer();
  const { data: ranked, error } = await sb.rpc("ranked_posts", { p_tag: tag ?? null, p_limit: tag ? 100 : 40 });
  if (error) {
    if (tag) return [];
    return (await sb.from("photos").select(PHOTO_WITH_MODEL).eq("status", "approved").order("created_at", { ascending: false }).limit(40)).data ?? [];
  }
  const ids = (ranked ?? []).map((r: any) => r.id as string);
  if (!ids.length) return [];
  const { data } = await sb.from("photos").select(PHOTO_WITH_MODEL).in("id", ids);
  return (data ?? []).sort((a: any, b: any) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

const demoItems = (): PhotoItem[] => demoPhotos.map((photo) => ({ kind: "photo", photo, model: demoModels.find((m) => m.id === photo.modelId)! }));
const sampleItems = () => (isDemo ? demoItems() : (mockupFeed() as PhotoItem[]));

/** Posts for Explore, or every post with one hashtag. Real posts first, then the labelled samples. */
export async function getPosts(tag?: string): Promise<PhotoItem[]> {
  const samples = sampleItems().filter((i) => !tag || tagsIn(i.photo.caption).includes(tag));
  return isDemo ? samples : [...await photoItems(await rankedRows(tag)), ...samples];
}

export async function getPost(id: string): Promise<PhotoItem | null> {
  const sample = sampleItems().find((i) => i.photo.id === id);
  if (sample || isDemo || !/^[0-9a-f-]{36}$/i.test(id)) return sample ?? null;
  const { data } = await (await supabaseServer()).from("photos").select(PHOTO_WITH_MODEL).eq("id", id).eq("status", "approved").maybeSingle();
  return data ? (await photoItems([data]))[0] : null;
}

/** Every hashtag, biggest first. Tags that only sample posts use come last and carry no count. */
export async function getTags(query = ""): Promise<Tag[]> {
  const q = query.trim().replace(/^#+/, "").toLowerCase().slice(0, 30);
  const { data } = isDemo ? { data: [] } : await (await supabaseServer()).rpc("list_tags", { p_q: q });
  const real = (data ?? []) as Tag[];
  const count: Record<string, number> = {};
  for (const i of sampleItems()) for (const t of tagsIn(i.photo.caption)) if (t.includes(q)) count[t] = (count[t] ?? 0) + 1;
  return [...real, ...Object.entries(count).filter(([t]) => !real.some((r) => r.tag === t))
    .sort((a, b) => b[1] - a[1]).map(([tag, n]) => ({ tag, posts: isDemo ? n : 0 }))];
}

/** Shares and shout-outs, newest first: made by one creator, about one creator, or everyone's. Empty until migration 0018 is applied. */
export async function getShares(who: { by?: string; about?: string } = {}, limit = 30): Promise<Share[]> {
  if (isDemo) return demoShares().filter((s) => (!who.by || s.by.id === who.by) && (!who.about || s.target.id === who.about));
  let q = (await supabaseServer()).from("creator_shares").select(`id, note, created_at, photo_id, photos(*),
    by:profiles!creator_shares_creator_id_fkey(${PROFILE_COLS}), target:profiles!creator_shares_target_id_fkey(${PROFILE_COLS})`);
  if (who.by) q = q.eq("creator_id", who.by);
  if (who.about) q = q.eq("target_id", who.about);
  const { data } = await q.order("created_at", { ascending: false }).limit(limit);
  // A banned creator or a post that was taken down isn't readable, so its share goes too
  return (data ?? []).filter((s: any) => s.by && s.target && (!s.photo_id || s.photos?.status === "approved")).map((s: any) => ({
    id: s.id, note: s.note, at: s.created_at, by: mapModel(s.by), target: mapModel(s.target), photo: s.photos ? mapPhoto(s.photos, previewBase()) : undefined }));
}

export type TaggedIn = { photo: Photo; by: Model; at: string };
/** Posts by other creators that tag this creator. */
export async function getTaggedIn(id: string): Promise<TaggedIn[]> {
  if (isDemo) return [{ photo: demoPhotos[1], by: demoModels[1], at: new Date().toISOString() }];
  const { data } = await (await supabaseServer()).from("photo_mentions").select(`created_at, photos!inner(${PHOTO_WITH_MODEL})`)
    .eq("creator_id", id).eq("photos.status", "approved").order("created_at", { ascending: false }).limit(50);
  return (data ?? []).map((t: any) => ({ at: t.created_at, photo: mapPhoto(t.photos, previewBase()), by: mapModel(t.photos.profiles) }));
}

/** Live streams first, then the best posts — interleaved for the swipe feed. `only` = just these creators (the Following tab). */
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
  if (only) streamQ = streamQ.in("model_id", only);
  const [{ data: streams }, photos] = await Promise.all([
    streamQ.order("started_at", { ascending: false }).limit(20),
    only ? followedRows(only) : rankedRows(),
  ]);
  const counts = await viewerCounts((streams ?? []).map((s: any) => s.room_name));
  const live = (streams ?? []).map((s: any) => ({ kind: "live" as const, stream: mapStream(s, counts[s.room_name]), model: mapModel(s.profiles) }));
  const ph = await photoItems(photos, only);
  const out: FeedItem[] = [];
  while (live.length || ph.length) {
    if (ph.length) out.push(ph.shift()!);
    if (live.length) out.push(live.shift()!);
    if (ph.length) out.push(ph.shift()!);
  }
  // Real creators always come first; mockups fill the feed after them.
  return only ? out : [...out, ...mockupFeed()];
}

/** Following tab: posts by the creators I follow and posts they shared, newest first by when they were posted or shared. */
async function followedRows(ids: string[]): Promise<any[]> {
  const sb = await supabaseServer();
  const [{ data: own }, { data: shared }] = await Promise.all([
    sb.from("photos").select(PHOTO_WITH_MODEL).eq("status", "approved").in("model_id", ids).order("created_at", { ascending: false }).limit(40),
    sb.from("creator_shares").select(`created_at, photos!inner(${PHOTO_WITH_MODEL})`).in("creator_id", ids).eq("photos.status", "approved").order("created_at", { ascending: false }).limit(20),
  ]);
  const at = new Map<string, { row: any; t: string }>();
  for (const row of own ?? []) at.set(row.id, { row, t: row.created_at });
  for (const s of (shared ?? []) as any[]) if (!at.has(s.photos.id)) at.set(s.photos.id, { row: s.photos, t: s.created_at });
  return [...at.values()].sort((a, b) => Date.parse(b.t) - Date.parse(a.t)).map((x) => x.row);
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
    // Saved lives stay while they fit in the creator's hours (migration 0017)
    replays: st.filter((s) => s.status === "ready"),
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
  const { data, error } = await sb.rpc("search_creators", { p_q: q, p_live_only: liveOnly, p_limit: 100 });
  if (error) throw new Error(error.message);
  const real = (data ?? []).map((r: any) => ({ liveId: r.live_id ?? undefined, posts: r.posts,
    model: mapModel({ ...r, id_verification_status: "verified" }) })); // the search only returns verified creators
  const taken = new Set(real.map((h: SearchHit) => h.model.handle));
  const mock = showMockups && !liveOnly ? demoModels.filter((m) => match(m) && !taken.has(m.handle)) : [];
  return [...real, ...mock.map((m) => ({ model: liveMockupModel(m), posts: posts(m.id) }))];
}
