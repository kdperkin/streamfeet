import { cookies } from "next/headers";
import { adminAccess } from "./admin-access";
import { CEO_COOKIE, ceoFromToken, type CeoId } from "./ceo-session";
import { isDemo } from "./config";

/** Which CEO login is using this page. An admin account counts as the main CEO. */
export async function ceoWho(): Promise<CeoId | null> {
  if (isDemo || !(await adminAccess()).ok) return null;
  return (await ceoFromToken((await cookies()).get(CEO_COOKIE)?.value)) ?? "ceo";
}
