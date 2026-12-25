import { notFound } from "next/navigation";
import ProfileView from "@/components/ProfileView";
import { isDemo } from "@/lib/config";
import { getFollowerCount, getFollowing, getProfile } from "@/lib/data";
import { getMe } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Profile({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const p = await getProfile(handle);
  if (!p) notFound();
  const [me, followers, following] = await Promise.all([getMe().catch(() => null), getFollowerCount(p.model.id).catch(() => null), getFollowing().catch(() => null)]);
  return <ProfileView {...p} demo={isDemo} isMe={me?.id === p.model.id} isFan={me?.role === "buyer"} followers={followers} following={!!following?.includes(p.model.id)} />;
}
