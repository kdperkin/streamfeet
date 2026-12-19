import AdminGate from "@/components/AdminGate";
import Link from "next/link";
import { artBg } from "@/components/Art";
import { AddCharacterForm, AgreementForm, StatusControls } from "@/components/AiCharacterAdmin";
import { AI_OWNER, USE_LABELS, getAdminAiData } from "@/lib/ai-characters";
import { fmtDate } from "@/lib/consent-records";

export const dynamic = "force-dynamic";

/** Admin: Manitech AI characters and their IP / commercial-use agreements. Separate from human creators. */
export default async function AiAdmin() {
  const data = await getAdminAiData();
  if (!data) return <AdminGate next="/ceo/ai-characters" />;
  const { chars, agreements } = data;
  const nameOf = (id: string | null) => (id ? chars.find((c) => c.id === id)?.fictional_name ?? "unknown" : "All characters");
  const signedFor = (id: string) => agreements.some((a) => a.executed && (a.character_id === id || a.character_id === null));
  return (
    <div className="page">
      <p><Link href="/ceo" className="muted">‹ Back to dashboard</Link></p>
      <h1>AI characters ({AI_OWNER})</h1>
      <p className="muted">Synthetic promotional characters. They are not creators: no profile, no sales, no messages, no lives, no verification. Their agreements are kept apart from creator consent forms. Public gallery: <Link href="/ai-characters">/ai-characters</Link>.</p>

      <h2>Characters ({chars.length})</h2>
      {chars.map((c) => (
        <div className="card" key={c.id}>
          <div className="row">
            <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span className="ai-thumb" style={{ background: c.imageUrl ? `center/cover url(${c.imageUrl})` : artBg(c.hue) }} />
              <b>{c.fictional_name}</b>
            </span>
            <span className={`status${c.status === "released" ? " ok" : ""}`}>{c.status === "held" ? "On hold" : c.status === "released" ? "Released" : "Retired"}</span>
          </div>
          <p className="muted">Cleared for: {c.allowed_uses.map((u) => USE_LABELS[u]).join(", ")}</p>
          <p className="muted">Signed agreement on file: {signedFor(c.id) ? "Yes" : "No"} · Provenance: {c.provenance_type ? `${c.provenance_type.replace("_", " ")}: ${c.provenance_ref}` : "not recorded"}</p>
          <StatusControls id={c.id} status={c.status} />
        </div>
      ))}
      <AddCharacterForm />

      <h2>IP and commercial-use agreements ({agreements.length})</h2>
      <div className="card" style={{ overflowX: "auto" }}>
        <table className="consent-table">
          <thead><tr><th>Uploaded</th><th>Covers</th><th>File</th><th>Signed</th></tr></thead>
          <tbody>{agreements.map((a) => (
            <tr key={a.id}><td>{fmtDate(a.uploaded_at)}</td><td>{nameOf(a.character_id)}</td>
              <td><a href={`/api/admin/ai-characters/agreements?id=${a.id}`} target="_blank" rel="noreferrer">{a.file_name}</a></td>
              <td>{a.executed ? `Yes: ${a.signed_by}` : "Unsigned draft"}</td></tr>
          ))}</tbody>
        </table>
        {agreements.length === 0 && <p className="muted">None filed yet.</p>}
      </div>
      <AgreementForm chars={chars.map((c) => ({ id: c.id, name: c.fictional_name }))} />
    </div>
  );
}
