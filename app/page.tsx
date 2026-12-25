import Feed from "@/components/Feed";
import { getMe } from "@/lib/auth";
import { getFeed, getFollowing } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home() {
  const following = await getFollowing().catch(() => null);
  const [items, followed, me] = await Promise.all([getFeed(), getFeed(following ?? []), getMe().catch(() => null)]);
  return <Feed items={items} followed={followed} following={following} meId={me?.id} canShare={me?.canPublish} />;
}
