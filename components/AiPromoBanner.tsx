import Link from "next/link";
import { artBg } from "@/components/Art";
import { AI_OWNER, getReleasedCharacters } from "@/lib/ai-characters";

/** Promo banner using released AI characters cleared for "banner" use. Renders nothing if none. */
export default async function AiPromoBanner() {
  const chars = (await getReleasedCharacters("banner")).slice(0, 3);
  if (!chars.length) return null;
  return (
    <Link href="/ai-characters" className="card ai-banner">
      <div style={{ display: "flex", gap: 6 }}>
        {chars.map((c) => <span key={c.id} className="ai-thumb" style={{ background: c.imageUrl ? `center/cover url(${c.imageUrl})` : artBg(c.hue) }} />)}
      </div>
      <span><b>Meet the AI Characters</b><br /><span className="muted" style={{ fontSize: 12 }}>AI-generated characters by {AI_OWNER}. Not real people.</span></span>
    </Link>
  );
}
