// Moderation hooks. Wire these to a real provider before launch
// (e.g. Hive, AWS Rekognition, or Google SafeSearch for images; PhotoDNA for CSAM hash matching).

export type ModerationResult = { allowed: boolean; reasons: string[]; needsHumanReview: boolean };

/** Called on every photo upload, before it can be approved. */
export async function moderateImage(_storagePath: string): Promise<ModerationResult> {
  // TODO: call provider. Until then every upload waits for a human in /admin.
  return { allowed: true, reasons: [], needsHumanReview: true };
}

/** Called on stream start and periodically on snapshots during a live (LiveKit egress image output). */
export async function moderateLiveSnapshot(_streamId: string, _imageUrl: string): Promise<ModerationResult> {
  return { allowed: true, reasons: [], needsHumanReview: false };
}

/** Basic text filter for titles, captions, bios. */
const BLOCKED = [/\b(minor|underage|teen|1[0-7]\s?y\/?o)\b/i, /\b(school\s?girl)\b/i,
  // Hashtags have no spaces, so these match on any part of one. Keep in step with unsafe_text() in migration 0018.
  /#\w*(teen|minor|underage|school_?girl|jailbait|loli|young|child|kid|barely_?legal|1[0-7]_?y_?o)/i];
export function moderateText(text: string): ModerationResult {
  const hits = BLOCKED.filter((r) => r.test(text)).map(String);
  return { allowed: hits.length === 0, reasons: hits, needsHumanReview: hits.length > 0 };
}
