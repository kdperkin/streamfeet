import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** The profile step needs an account. Without this, signed-out people filled in the form and only then saw "Sign in first". */
export default async function Layout({ children }: { children: React.ReactNode }) {
  if (!isDemo && !(await (await supabaseServer()).auth.getUser()).data.user) redirect("/login?notice=setup");
  return children;
}
