import Feed from "@/components/Feed";
import { getFeed } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Home() {
  return <Feed items={await getFeed()} />;
}
