import Logo from "@/components/Logo";

export const dynamic = "force-dynamic";

/**
 * Landing page for links in Supabase emails (confirm sign-up, magic link, password reset).
 * The link only shows a button. The one-time token is used when the person taps it, so
 * email security scanners (Outlook Safe Links, Gmail previews) that open links can't use it up.
 */
export default async function Confirm({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { token_hash = "", type = "email", next = "" } = await searchParams;
  const label = type === "recovery" ? "Reset my password" : type === "magiclink" ? "Log me in" : "Confirm my email";
  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 16, textAlign: "center" }}>
      <Logo />
      {token_hash ? (
        <form method="post" action="/auth/confirm/verify" style={{ display: "grid", gap: 12 }}>
          <input type="hidden" name="token_hash" value={token_hash} />
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="next" value={next} />
          <p className="muted">One more tap to finish.</p>
          <button className="cta" type="submit">{label}</button>
        </form>
      ) : (
        <p className="muted">This link is missing its code. Open the newest email from Streamfeet, or <a href="/login">log in</a>.</p>
      )}
    </div>
  );
}
