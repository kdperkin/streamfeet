import { notFound } from "next/navigation";
import PostGrid from "@/components/PostGrid";
import { Head } from "@/components/SettingsUI";
import { getPosts } from "@/lib/data";
import { cleanTag } from "@/lib/tags";

export const dynamic = "force-dynamic";

/** Every post with one hashtag, for fans and creators. */
export default async function TagPage({ params }: { params: Promise<{ tag: string }> }) {
  const tag = cleanTag(decodeURIComponent((await params).tag));
  if (!tag) notFound();
  const items = await getPosts(tag);
  const real = items.filter((i) => !i.photo.sample).length;
  return (
    <div className="page">
      <Head title={`#${tag}`} back="/search?tab=tags" />
      {real > 0 && <p className="muted" style={{ textAlign: "center" }}>{real} {real === 1 ? "post" : "posts"}</p>}
      <PostGrid items={items} />
      {items.length === 0 && <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>No posts with #{tag} yet.</p>}
    </div>
  );
}
