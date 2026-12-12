import Link from "next/link";
import { notFound } from "next/navigation";
import { POLICIES, POLICIES_UPDATED, getPolicy } from "@/lib/legal";

export function generateStaticParams() {
  return POLICIES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = getPolicy((await params).slug);
  return { title: p ? `${p.title} · Streamfeet` : "Policies · Streamfeet" };
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = getPolicy((await params).slug);
  if (!p) notFound();
  return (
    <div className="page legal">
      <Link href="/legal">‹ All policies</Link>
      <h1>{p.title}</h1>
      <p className="muted">Last updated {POLICIES_UPDATED}</p>
      <p>{p.summary}</p>
      {p.sections.map((s) => (
        <div key={s.h} className="card">
          <h2>{s.h}</h2>
          {s.p?.map((t, i) => <p key={i}>{t}</p>)}
          {s.list && <ul>{s.list.map((t, i) => <li key={i}>{t}</li>)}</ul>}
        </div>
      ))}
    </div>
  );
}
