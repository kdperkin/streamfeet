/** Only same-site paths are allowed as a return address after login. */
export function safeNext(raw: string | null | undefined): string | null {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\") ? raw : null;
}

/** Where a signed-in person goes: back to what they were doing, their dashboard, or the profile step if it isn't done. */
export function afterLogin(hasProfile: boolean, next: string | null): string {
  if (hasProfile) return next ?? "/dashboard"; // creators are sent on to /creator from there
  return next && next !== "/onboarding" ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding";
}
