/** Handles must match the database rule: 3–24 of a-z, 0-9 or _. */
export const HANDLE_RE = /^[a-z0-9_]{3,24}$/;

/** Turns any typed name ("Kevo Gravey", "José!") into a valid handle ("kevo_gravey", "jose"). */
export function toHandle(name: string): string {
  let h = String(name ?? "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "") // drop accents
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_") // spaces and symbols become _
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 24)
    .replace(/_$/, "");
  if (h.length < 3) h = (h + "_fan").replace(/^_/, "").padEnd(3, "0");
  return h;
}

/** Adds digits to a handle that is already taken, staying within 24 characters. */
export function withSuffix(handle: string): string {
  const n = String(Math.floor(100 + Math.random() * 9900));
  return `${handle.slice(0, 24 - n.length - 1)}_${n}`;
}

/** Plain words for database errors, so people never see raw Postgres messages. */
export function friendlyDbError(e: { code?: string; message?: string } | null | undefined, fallback = "Couldn't save. Please try again."): string {
  if (!e) return fallback;
  if (e.code === "23505") return "That name is already taken. Try another.";
  if (e.code === "23514" && /handle/.test(e.message ?? "")) return "Use 3–24 letters, numbers or _ for your handle.";
  if (e.code === "23514" && /birthdate|age/.test(e.message ?? "")) return "You must be 18+.";
  return fallback;
}
