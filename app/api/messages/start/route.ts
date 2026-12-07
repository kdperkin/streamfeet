import { NextResponse } from "next/server";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

/** POST { userId } -> { id } opens or reuses a chat with that person. */
export async function POST(req: Request) {
  const { userId } = await req.json().catch(() => ({}));
  if (isDemo) return NextResponse.json({ id: "c1", demo: true });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("start_conversation", { p_other: userId });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ id: data });
}
