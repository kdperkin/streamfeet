import { listSignups } from "@/lib/signups";

export const dynamic = "force-dynamic";

/** CSV of every sign-up (admins only). */
export async function GET() {
  const rows = await listSignups();
  if (!rows) return new Response("Admins only", { status: 403 });
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["signed_up_at", "email", "email_confirmed", "handle", "display_name", "role", "id_status", "consent_signed", "banned", "last_sign_in_at", "user_id"];
  const lines = rows.map((r) => [r.signed_up_at, r.email, r.email_confirmed ? "yes" : "no", r.handle, r.display_name, r.role ?? "no profile",
    r.id_status, r.consent_signed ? "yes" : "no", r.banned ? "yes" : "no", r.last_sign_in_at, r.id].map(q).join(","));
  const day = new Date().toISOString().slice(0, 10);
  return new Response([head.join(","), ...lines].join("\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="streamfeet-signups-${day}.csv"` },
  });
}
