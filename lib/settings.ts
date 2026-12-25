/** Privacy, message and notification choices (table user_settings, migration 0012). */
export type UserSettings = {
  showInSearch: boolean; allowDms: "everyone" | "customers" | "none"; readReceipts: boolean;
  notifyMessages: boolean; notifyLive: boolean;
};
export const DEFAULT_SETTINGS: UserSettings = { showInSearch: true, allowDms: "everyone", readReceipts: true, notifyMessages: true, notifyLive: true };

const COLUMN: Record<keyof UserSettings, string> = {
  showInSearch: "show_in_search", allowDms: "allow_dms", readReceipts: "read_receipts", notifyMessages: "notify_messages", notifyLive: "notify_live",
};
export const fromRow = (r: Record<string, unknown> | null | undefined): UserSettings =>
  r ? (Object.fromEntries(Object.entries(COLUMN).map(([k, c]) => [k, r[c]])) as UserSettings) : DEFAULT_SETTINGS;

/** Only known keys with valid values become columns. Returns null if anything is off. */
export function toColumns(b: Record<string, unknown>): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b ?? {})) {
    if (!Object.hasOwn(COLUMN, k)) return null;
    if (k === "allowDms" ? !["everyone", "customers", "none"].includes(v as string) : typeof v !== "boolean") return null;
    out[COLUMN[k as keyof UserSettings]] = v;
  }
  return Object.keys(out).length ? out : null;
}
