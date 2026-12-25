import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { signedInDest } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export const dynamic = "force-dynamic";

/** Already signed in? Skip the form and open the dashboard (or the unfinished profile step). */
export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next } = await searchParams;
  const dest = await signedInDest(safeNext(typeof next === "string" ? next : null));
  if (dest) redirect(dest);
  return <LoginForm />;
}
