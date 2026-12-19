import AdminGate from "@/components/AdminGate";
import Link from "next/link";
import { CONSENT_LABELS } from "@/lib/consent";
import { fmtDate, getConsent } from "@/lib/consent-records";
import PrintButton from "@/components/PrintButton";

export const dynamic = "force-dynamic";

/** One signed agreement, laid out to print or save as PDF for legal files. */
export default async function ConsentRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getConsent(id);
  if (r === "forbidden") return <AdminGate next="/ceo/consents" />;
  if (!r) return <div className="page"><h1>Record not found</h1></div>;
  return (
    <div className="page">
      <p className="noprint"><Link href="/ceo/consents" className="muted">‹ All agreements</Link> <PrintButton /></p>
      <h1>Signed creator agreement</h1>
      <div className="card">
        <table className="consent-table"><tbody>
          <tr><th>Creator</th><td>@{r.handle}</td></tr>
          <tr><th>Signed name</th><td><b>{r.signature_name}</b></td></tr>
          <tr><th>Signed at</th><td>{fmtDate(r.signed_at)} ({r.signed_at})</td></tr>
          <tr><th>Form version</th><td>{r.form_version}</td></tr>
          <tr><th>IP address</th><td>{r.ip_address ?? "not recorded"}</td></tr>
          <tr><th>Device</th><td style={{ wordBreak: "break-word" }}>{r.user_agent ?? "not recorded"}</td></tr>
          <tr><th>User id</th><td style={{ wordBreak: "break-all" }}>{r.user_id}</td></tr>
          <tr><th>Record id</th><td style={{ wordBreak: "break-all" }}>{r.id}</td></tr>
          <tr><th>Form SHA-256</th><td style={{ wordBreak: "break-all" }}>{r.form_sha256}</td></tr>
        </tbody></table>
      </div>
      <h2>Boxes ticked</h2>
      <div className="card">
        {Object.entries(r.checkboxes ?? {}).map(([k, v]) => (
          <div className="check" key={k}><span>{v ? "☑" : "☐"}</span><span>{CONSENT_LABELS[k] ?? k}</span></div>
        ))}
      </div>
      <h2>Full text the creator saw</h2>
      <div className="card"><pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 13, margin: 0 }}>{r.form_text}</pre></div>
    </div>
  );
}
