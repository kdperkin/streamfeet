import AiCharacterCard from "@/components/AiCharacterCard";
import { AI_OWNER, getReleasedCharacters } from "@/lib/ai-characters";

export const dynamic = "force-dynamic";

/** Public AI Character Gallery: released synthetic characters only, clearly labeled. Separate from creators. */
export default async function AiGallery() {
  const chars = await getReleasedCharacters("gallery");
  return (
    <div className="page">
      <h1>AI Character Gallery</h1>
      <p className="muted">Every character here is <b>AI-generated</b> and fictional, owned by {AI_OWNER}. They are not real people, not Streamfeet creators, and nothing here is for sale. Real creators are ID-verified and appear in the main feed.</p>
      <div className="ai-grid">{chars.map((c) => <AiCharacterCard key={c.id} c={c} />)}</div>
      {chars.length === 0 && <p className="muted">No characters yet.</p>}
    </div>
  );
}
