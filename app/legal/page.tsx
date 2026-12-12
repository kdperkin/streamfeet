import Link from "next/link";
import { COMPANY, POLICIES, POLICIES_UPDATED } from "@/lib/legal";

export const metadata = { title: "Policies · Streamfeet" };

/** Policy index: linked from the age gate, settings, onboarding and the report sheet. Readable without passing the age gate. */
export default function Legal() {
  return (
    <div className="page legal">
      <h1>Policies</h1>
      <p className="muted">Streamfeet is operated by {COMPANY.legalName}. Last updated {POLICIES_UPDATED}.</p>
      <div className="card">
        {POLICIES.map((p) => (
          <Link key={p.slug} href={`/legal/${p.slug}`} className="list-btn">
            <b>{p.title}</b><br /><span className="muted">{p.summary}</span>
          </Link>
        ))}
      </div>
      <div className="card">
        <h2>Contact</h2>
        <p className="muted">Support: {COMPANY.supportEmail}<br />Report abuse or illegal content: {COMPANY.abuseEmail}<br />Law enforcement: {COMPANY.lawEnforcementEmail}<br />{COMPANY.legalName}, {COMPANY.address}</p>
      </div>
    </div>
  );
}
