import { notFound } from "next/navigation";
import Feed from "@/components/Feed";
import { getMe } from "@/lib/auth";
import { getFollowing, getPost } from "@/lib/data";

export const dynamic = "force-dynamic";

/** One post, full screen. Explore, hashtags and shares open here. */
export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const [item, following, me] = await Promise.all([getPost((await params).id), getFollowing().catch(() => null), getMe().catch(() => null)]);
  if (!item) notFound();
  return <Feed single items={[item]} followed={[]} following={following} meId={me?.id} canShare={me?.canPublish} />;
}
