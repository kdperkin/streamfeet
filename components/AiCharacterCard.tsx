import { artBg } from "@/components/Art";
import { AI_DISCLOSURE, AI_LABEL, type AiCharacter } from "@/lib/ai-characters";

/** Public card for an AI character. Always labeled; no buy, message, follow or verified badge. */
export default function AiCharacterCard({ c }: { c: AiCharacter }) {
  return (
    <div className="card ai-card">
      <div className="ai-img" style={{ background: c.imageUrl ? `center/cover url(${c.imageUrl})` : artBg(c.hue) }} role="img" aria-label={`${c.fictional_name}, ${AI_LABEL}`}>
        <span className="ai-tag">🤖 AI-generated</span>
      </div>
      <b>{c.fictional_name}</b>
      <p className="muted" style={{ margin: "4px 0" }}>{c.description}</p>
      <p className="muted" style={{ fontSize: 11, margin: 0 }}>{AI_DISCLOSURE}</p>
    </div>
  );
}
