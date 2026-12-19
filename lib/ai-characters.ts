import { adminAccess } from "@/lib/admin-access";
// AI Character Gallery: synthetic promotional characters owned by Manitech Corporation.
// Kept apart from human creators on purpose: not profiles, not sellers, never "verified", and their
// paperwork lives in ai_character_agreements, never in creator_consents. See migration 0007.
import { getMe } from "./auth";
import { isDemo } from "./config";
import { supabaseAdmin, supabaseServer } from "./supabase/server";

export const AI_OWNER = "Manitech Corporation";
export const AI_LABEL = "AI-generated character";
export const AI_DISCLOSURE = `Fictional character created with AI and owned by ${AI_OWNER}. Not a real person and not a Streamfeet creator.`;
export const AI_USES = ["gallery", "banner", "landing", "demo"] as const;
export type AiUse = (typeof AI_USES)[number];
export const USE_LABELS: Record<AiUse, string> = { gallery: "AI Character Gallery", banner: "Promo banners", landing: "Landing pages", demo: "App demos" };

export type AiCharacter = {
  id: string; fictional_name: string; description: string; owner_org: string;
  status: "held" | "released" | "retired"; allowed_uses: AiUse[];
  provenance_type: string | null; provenance_ref: string | null; released_at: string | null; created_at: string;
  imageUrl?: string; hue: number;
};
export type AiAgreement = { id: string; character_id: string | null; title: string; licensor: string; effective_date: string | null; file_name: string; executed: boolean; signed_by: string | null; uploaded_at: string };

// Demo mode: neutral placeholder art and placeholder names only.
const demoChars: AiCharacter[] = [
  { id: "ai1", fictional_name: "Sample Character A", description: "Placeholder art. Upload Manitech's characters in /ceo/ai-characters.", owner_org: AI_OWNER, status: "released", allowed_uses: ["gallery", "banner", "landing", "demo"], provenance_type: "generator_output", provenance_ref: "demo", released_at: new Date().toISOString(), created_at: new Date().toISOString(), hue: 330 },
  { id: "ai2", fictional_name: "Sample Character B", description: "Placeholder art.", owner_org: AI_OWNER, status: "released", allowed_uses: ["gallery", "demo"], provenance_type: "license_record", provenance_ref: "demo", released_at: new Date().toISOString(), created_at: new Date().toISOString(), hue: 260 },
  { id: "ai3", fictional_name: "Sample Character C", description: "On hold until provenance is recorded.", owner_org: AI_OWNER, status: "held", allowed_uses: ["gallery"], provenance_type: null, provenance_ref: null, released_at: null, created_at: new Date().toISOString(), hue: 30 },
];

const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
async function withImages(rows: any[]): Promise<AiCharacter[]> {
  const db = supabaseAdmin();
  return Promise.all(rows.map(async (r) => ({ ...r, hue: hue(r.id),
    imageUrl: r.image_path ? (await db.storage.from("ai-character-images").createSignedUrl(r.image_path, 3600)).data?.signedUrl : undefined })));
}

/** Public: released characters, optionally only those cleared for a given use. */
export async function getReleasedCharacters(use: AiUse = "gallery"): Promise<AiCharacter[]> {
  if (isDemo) return demoChars.filter((c) => c.status === "released" && c.allowed_uses.includes(use));
  const sb = await supabaseServer();
  const { data } = await sb.from("ai_characters").select("*").eq("status", "released").contains("allowed_uses", [use])
    .order("released_at", { ascending: false }).limit(200);
  return withImages(data ?? []);
}

/** Admin: everything, including held characters and agreements. null = not an admin. */
export async function getAdminAiData(): Promise<{ chars: AiCharacter[]; agreements: AiAgreement[] } | null> {
  if (isDemo) return { chars: demoChars, agreements: [] };
  if (!(await adminAccess()).ok) return null;
  const sb = supabaseAdmin();
  const [{ data: c }, { data: a }] = await Promise.all([
    sb.from("ai_characters").select("*").order("created_at", { ascending: false }),
    sb.from("ai_character_agreements").select("id, character_id, title, licensor, effective_date, file_name, executed, signed_by, uploaded_at").order("uploaded_at", { ascending: false }),
  ]);
  return { chars: await withImages(c ?? []), agreements: (a ?? []) as AiAgreement[] };
}
