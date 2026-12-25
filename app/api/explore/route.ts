import { NextResponse } from "next/server";
import { getMe } from "@/lib/auth";
import { getPosts, getShares, getTags } from "@/lib/data";

/** GET -> { posts, tags, shares, meId } for Explore. ?tags=1&q= -> only the hashtags that match. Open to everyone, signed in or not. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  try {
    const tags = getTags(p.get("q") ?? "");
    if (p.get("tags")) return NextResponse.json({ tags: await tags });
    const [posts, shares, me] = await Promise.all([getPosts(), getShares({}, 12), getMe()]);
    return NextResponse.json({ posts, shares, tags: await tags, meId: me?.id });
  } catch (e) {
    console.error("explore", (e as Error).message);
    return NextResponse.json({ error: "Explore isn't working right now. Try again." }, { status: 500 });
  }
}
