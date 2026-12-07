// Server-side reads of signed creator agreements for the CEO dashboard. Read-only on purpose:
// there is no update or delete path in the app, and the database blocks it too (migration 0006).
import { getMe } from "./auth";
import { isDemo } from "./config";
import { demoConsents } from "./demo-data";
import { supabaseServer } from "./supabase/server";

export type ConsentRecord = {
  id: string; user_id: string; handle: string; signature_name: string;
  form_version: string; form_text: string; form_sha256: string;
  checkboxes: Record<string, boolean>; all_accepted: boolean;
  ip_address: string | null; user_agent: string | null; signed_at: string;
};

/** null = not an admin. */
export async function listConsents(limit = 500): Promise<ConsentRecord[] | null> {
  if (isDemo) return demoConsents().slice(0, limit);
  const me = await getMe();
  if (me?.role !== "admin") return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("creator_consents").select("*").order("signed_at", { ascending: false }).limit(limit);
  return (data ?? []) as ConsentRecord[];
}

export async function getConsent(id: string): Promise<ConsentRecord | null | "forbidden"> {
  if (isDemo) return demoConsents().find((c) => c.id === id) ?? null;
  const me = await getMe();
  if (me?.role !== "admin") return "forbidden";
  const sb = await supabaseServer();
  const { data } = await sb.from("creator_consents").select("*").eq("id", id).maybeSingle();
  return (data as ConsentRecord) ?? null;
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" }) + " ET";

export type ConsentDocument = { id: string; handle: string; file_name: string; size_bytes: number; note: string | null; uploaded_at: string };

/** Signed consent PDFs the CEO uploaded (admin only). Not shown on public profiles. */
export async function listConsentDocs(limit = 500): Promise<ConsentDocument[] | null> {
  if (isDemo) return [];
  const me = await getMe();
  if (me?.role !== "admin") return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("creator_consent_documents").select("id, handle, file_name, size_bytes, note, uploaded_at")
    .order("uploaded_at", { ascending: false }).limit(limit);
  return (data ?? []) as ConsentDocument[];
}
