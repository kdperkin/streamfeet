import { redirect } from "next/navigation";
import Link from "next/link";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";

/** Pages only creators can use. Signed-out visitors log in first; fans see how to become a creator instead of a form that would fail. */
export default async function CreatorOnly({ next, children }: { next: string; children: React.ReactNode }) {
  if (isDemo) return children;
  const me = await getMe();
  if (!me) redirect(`/login?next=${encodeURIComponent(next)}`);
  return me.role === "buyer" ? <BecomeCreator /> : children;
}

export function BecomeCreator() {
  return (
    <div className="page" style={{ display: "grid", placeItems: "center", textAlign: "center" }}>
      <div>
        <div style={{ fontSize: 56 }}>✨</div>
        <h1>This is for creators</h1>
        <p className="muted">You have a fan account. Become a creator to post, go live and get paid.</p>
        <Link href="/onboarding" className="cta full">Become a creator</Link>
        <Link href="/dashboard" className="cta ghost full">Back to my dashboard</Link>
      </div>
    </div>
  );
}
