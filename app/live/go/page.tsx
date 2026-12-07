import GoLive from "@/components/GoLive";
import { getMe } from "@/lib/auth";
import { isDemo, liveEnabled } from "@/lib/config";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function GoLivePage() {
  const me = await getMe();
  if (!me) redirect("/login");
  return <GoLive demo={isDemo || !liveEnabled} canPublish={me.canPublish} handle={me.handle} />;
}
