/** Hashtags in a caption, lowercase, no repeats. Same rule as sync_photo_tags() in migration 0018. */
export const tagsIn = (text: string) => [...new Set([...text.toLowerCase().matchAll(/#([a-z0-9_]{2,30})(?![a-z0-9_])/g)].map((m) => m[1]))];
export const cleanTag = (t: string) => { const x = t.toLowerCase().replace(/^#+/, ""); return /^[a-z0-9_]{2,30}$/.test(x) ? x : null; };
