// Data access. In demo mode returns sample data; otherwise reads Supabase.
import { isDemo } from "./config";
import { demoModels, demoPhotos, demoStreams } from "./demo-data";
import type { FeedItem, Model, Photo, Stream } from "./types";
import { supabaseServer } from "./supabase/server";
import { viewerCounts } from "./livekit";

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
    hue: hueFrom(p.id), previewUrl: p.preview_path ? `${previewBase}/${p.preview_path}` : undefined };
}
const previewBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/previews`;

/** Live streams first, then newest photos — interleaved for the swipe feed. */
export async function getFeed(): Promise<FeedItem[]> {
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
  const sb = await supabaseServer();
  const [{ data: streams }, { data: photos }] = await Promise.all([
    sb.from("streams").select("*, profiles!inner(*)").eq("status", "live").order("started_at", { ascending: false }).limit(20),
    sb.from("photos").select("*, profiles!inner(*)").eq("status", "approved").order("created_at", { ascending: false }).limit(40),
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
  return out;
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
  const { data: p } = await sb.from("profiles").select("*").eq("handle", handle).maybeSingle();
  if (!p) return null;
  const [{ data: photos }, { data: streams }] = await Promise.all([
    sb.from("photos").select("*").eq("model_id", p.id).eq("status", "approved").order("created_at", { ascending: false }),
    sb.from("streams").select("*").eq("model_id", p.id).in("status", ["live", "ready"]).order("started_at", { ascending: false }),
  ]);
  const st = (streams ?? []).map(mapStream);
  return {
    model: mapModel(p),
    photos: (photos ?? []).map((x: any) => mapPhoto(x, previewBase())),
    live: st.find((s) => s.status === "live"),
    // Belt and braces: hide anything past its 7-day expiry even before the cron runs
    replays: st.filter((s) => s.status === "ready" && s.expiresAt && Date.parse(s.expiresAt) > now),
  };
}

export async function getStream(id: string): Promise<{ stream: Stream; model: Model } | null> {
  if (isDemo) {
    const stream = demoStreams.find((s) => s.id === id);
    if (!stream) return null;
    return { stream, model: demoModels.find((m) => m.id === stream.modelId)! };
  }
  const sb = await supabaseServer();
  const { data } = await sb.from("streams").select("*, profiles!inner(*)").eq("id", id).maybeSingle();
  if (!data) return null;
  const counts = data.status === "live" ? await viewerCounts([data.room_name]) : {};
  return { stream: mapStream(data, counts[data.room_name]), model: mapModel((data as any).profiles) };
}
