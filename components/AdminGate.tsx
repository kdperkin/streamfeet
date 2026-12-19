import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { ceoLoginConfigured } from "@/lib/ceo-session";

/** Shown instead of "Admins only": says who is signed in (if anyone) and what to do next. */
export default async function AdminGate({ next = "/ceo" }: { next?: string }) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (ceoLoginConfigured()) return (
    <div className="page">
      <h1>CEO dashboard</h1>
      <Link href={`/ceo/login?next=${encodeURIComponent(next)}`} className="cta full">Sign in with the CEO username and password</Link>
    </div>
  );
  return (
    <div className="page">
      <h1>CEO dashboard</h1>
      {!user ? (
        <div className="card">
          <p>You're not logged in on this browser.</p>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="cta full">Log in</Link>
          <p className="muted">Log in with your admin account, then you'll come straight back here.</p>
        </div>
      ) : (
        <div className="card">
          <p>You're logged in as <b>{user.email}</b>, which isn't an admin account.</p>
          <p className="muted">Log out and log in with your admin account, or ask the owner to make this account an admin.</p>
          <Link href="/settings" className="cta ghost">Go to Settings to log out</Link>
        </div>
      )}
    </div>
  );
}
