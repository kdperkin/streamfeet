import { isDemo } from "./config";
import { supabaseAdmin } from "./supabase/server";

/**
 * True when SUPABASE_SERVICE_ROLE_KEY is set AND Supabase accepts it.
 * 2026-12-19: a wrong key in Vercel broke sign-up ("Invalid API key"), payouts and webhooks
 * while everything else looked fine, so the admin page and /api/health check it for real.
 */
export async function serverKeyWorks(): Promise<boolean> {
  if (isDemo) return true;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const { error } = await supabaseAdmin().auth.admin.listUsers({ page: 1, perPage: 1 });
  return !error;
}

export const isBadKeyError = (msg?: string) => /invalid api key|jwt|unauthorized|not allowed/i.test(msg ?? "");
