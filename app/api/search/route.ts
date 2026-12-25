import { NextResponse } from "next/server";
import { searchCreators } from "@/lib/data";

/** GET ?q=&live=1 -> creators whose name, username or bio matches. Works signed out too. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  try {
    return NextResponse.json(await searchCreators(p.get("q") ?? "", p.get("live") === "1"));
  } catch (e) {
    console.error("search", (e as Error).message);
    return NextResponse.json({ error: "Search isn't working right now. Try again." }, { status: 500 });
  }
}
