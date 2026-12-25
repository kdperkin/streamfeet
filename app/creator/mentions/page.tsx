import CreatorOnly from "@/components/CreatorOnly";
import { Head } from "@/components/SettingsUI";
import ShareCard from "@/components/ShareCard";
import TaggedCard from "@/components/TaggedCard";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { getShares, getTaggedIn } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Who shared, shouted out or tagged me, with a way to take each one down. */
export default async function Mentions() {
  const me = await getMe();
  const [shares, tagged] = me ? await Promise.all([getShares({ about: me.id }, 50), getTaggedIn(me.id)]) : [[], []];
  return (
    <CreatorOnly next="/creator/mentions">
      <div className="page">
        <Head title="Shout-outs and tags" back="/creator" />
        <h2>About you</h2>
        {shares.map((s) => <ShareCard key={s.id} share={s} meId={me?.id} demo={isDemo} />)}
        {shares.length === 0 && <p className="muted">When a creator shares your post or shouts you out, it shows here.</p>}
        <h2 style={{ marginTop: 20 }}>Posts you're tagged in</h2>
        {tagged.map((t) => <TaggedCard key={t.photo.id} item={t} />)}
        {tagged.length === 0 && <p className="muted">When a creator tags @{me?.handle} in a post, it shows here.</p>}
      </div>
    </CreatorOnly>
  );
}
