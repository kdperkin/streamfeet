export const config = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  // LIVEKIT_URL (server only) wins; NEXT_PUBLIC_LIVEKIT_URL still works for older setups.
  livekitUrl: process.env.LIVEKIT_URL || process.env.NEXT_PUBLIC_LIVEKIT_URL || "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  replayTtlDays: Number(process.env.REPLAY_TTL_DAYS ?? 7),
  platformFeePercent: Number(process.env.PLATFORM_FEE_PERCENT ?? 20),
};

/** Demo mode = no Supabase keys. Everything runs on sample data in the browser. */
export const isDemo = !config.supabaseUrl || !config.supabaseAnonKey;
/** Live streaming needs all three LiveKit values. Missing any one = demo camera preview. Server-only. */
export const liveEnabled = !!(config.livekitUrl && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
/** Recordings (7-day replays) only run once an S3-compatible bucket is set. Going live works without it. */
export const recordingEnabled = !!(process.env.RECORDINGS_S3_ENDPOINT && process.env.RECORDINGS_S3_ACCESS_KEY && process.env.RECORDINGS_S3_SECRET);
/** Mockup creators (lib/demo-data.ts) also show on the live site, after real posts. Set SHOW_MOCKUPS=off in Vercel to hide them. */
export const showMockups = process.env.SHOW_MOCKUPS !== "off";
