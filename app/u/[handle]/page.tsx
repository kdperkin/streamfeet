import { notFound } from "next/navigation";
import ProfileView from "@/components/ProfileView";
import { isDemo } from "@/lib/config";
import { getProfile } from "@/lib/data";
import { getMe } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Profile({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const p = await getProfile(handle);
  if (!p) notFound();
  const me = await getMe().catch(() => null);
  return <ProfileView {...p} demo={isDemo} isMe={me?.id === p.model.id} isFan={me?.role === "buyer"} />;
}
