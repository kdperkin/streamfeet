import { CONSENT_KEYS } from "@/lib/consent";
import { listConsents } from "@/lib/consent-records";

export const dynamic = "force-dynamic";

/** CSV of every signed creator agreement (admins only). */
export async function GET() {
  const rows = await listConsents(100000);
  if (!rows) return new Response("Admins only", { status: 403 });
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["signed_at", "handle", "signature_name", "form_version", ...CONSENT_KEYS, "ip_address", "user_agent", "user_id", "record_id", "form_sha256"];
  const lines = rows.map((r) => [r.signed_at, r.handle, r.signature_name, r.form_version,
    ...CONSENT_KEYS.map((k) => (r.checkboxes?.[k] ? "yes" : "no")), r.ip_address, r.user_agent, r.user_id, r.id, r.form_sha256].map(q).join(","));
  const day = new Date().toISOString().slice(0, 10);
  return new Response([head.join(","), ...lines].join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="streamfeet-creator-agreements-${day}.csv"` },
  });
}
