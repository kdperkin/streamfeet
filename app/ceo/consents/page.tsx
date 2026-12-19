import AdminGate from "@/components/AdminGate";
import Link from "next/link";
import { CONSENT_KEYS } from "@/lib/consent";
import { fmtDate, listConsentDocs, listConsents } from "@/lib/consent-records";
import ConsentDocUpload from "@/components/ConsentDocUpload";

export const dynamic = "force-dynamic";

/** CEO dashboard: every signed creator agreement, newest first. Read-only; kept for legal records. */
export default async function Consents() {
  const rows = await listConsents();
  if (!rows) return <AdminGate next="/ceo/consents" />;
  const docs = (await listConsentDocs()) ?? [];
  return (
    <div className="page">
      <p className="noprint"><Link href="/ceo" className="muted">‹ Back to dashboard</Link></p>
      <h1>Signed creator agreements ({rows.length})</h1>
      <p className="muted">Every creator signs before they can post or go live. Records are permanent: they cannot be edited or deleted, even by admins, and they stay after an account is deleted.</p>
      <p className="noprint"><a className="cta" href="/api/admin/consents/export">⬇ Download all (CSV)</a></p>
      <div className="card" style={{ overflowX: "auto" }}>
        <table className="consent-table">
          <thead><tr><th>Signed</th><th>Creator</th><th>Signed name</th><th>Version</th><th>Boxes</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const ticked = CONSENT_KEYS.filter((k) => r.checkboxes?.[k]).length;
              return (
                <tr key={r.id}>
                  <td>{fmtDate(r.signed_at)}</td>
                  <td>@{r.handle}</td>
                  <td>{r.signature_name}</td>
                  <td>{r.form_version}</td>
                  <td>{ticked === CONSENT_KEYS.length ? "✓ all " : ""}{ticked}/{Object.keys(r.checkboxes ?? {}).length || CONSENT_KEYS.length}</td>
                  <td><Link href={`/ceo/consents/${r.id}`}>View</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted">No signed agreements yet.</p>}
      </div>

      <h2>Uploaded signed PDFs ({docs.length})</h2>
      <div className="card" style={{ overflowX: "auto" }}>
        <table className="consent-table">
          <thead><tr><th>Uploaded</th><th>Creator</th><th>File</th><th>Note</th></tr></thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <td>{fmtDate(d.uploaded_at)}</td>
                <td>@{d.handle}</td>
                <td><a href={`/api/admin/consent-docs?id=${d.id}`} target="_blank" rel="noreferrer">{d.file_name}</a> <span className="muted">({Math.ceil(d.size_bytes / 1024)} KB)</span></td>
                <td>{d.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {docs.length === 0 && <p className="muted">No PDFs uploaded yet.</p>}
      </div>
      <div className="noprint"><ConsentDocUpload /></div>
    </div>
  );
}
