export const config = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  livekitUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  replayTtlDays: Number(process.env.REPLAY_TTL_DAYS ?? 7),
  platformFeePercent: Number(process.env.PLATFORM_FEE_PERCENT ?? 20),
};

/** Demo mode = no Supabase keys. Everything runs on sample data in the browser. */
export const isDemo = !config.supabaseUrl || !config.supabaseAnonKey;
export const liveEnabled = !!config.livekitUrl;
