import { fanPass } from "@/lib/affiliate-access";
import { notFound } from "next/navigation";
import ProfileView from "@/components/ProfileView";
import { isDemo } from "@/lib/config";
import { getFollowerCount, getFollowing, getProfile, getShares } from "@/lib/data";
import { getMe } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Profile({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const p = await getProfile(handle);
  if (!p) notFound();
  const [me, followers, following, shares] = await Promise.all([getMe().catch(() => null), getFollowerCount(p.model.id).catch(() => null), getFollowing().catch(() => null),
    p.model.mockup && !isDemo ? [] : getShares({ by: p.model.id }).catch(() => [])]);
  return <ProfileView complimentary={!!me && await fanPass(me.id,p.model.id)} {...p} demo={isDemo} isMe={me?.id === p.model.id} isFan={me?.role === "buyer"} followers={followers} following={!!following?.includes(p.model.id)}
    shares={shares} canShare={me?.canPublish} meId={me?.id} />;
}
