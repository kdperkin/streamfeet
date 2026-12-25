// Creator consent form: one source of truth for the onboarding screen, the API and the CEO dashboard.
// Changing any wording? Bump CONSENT_VERSION. Every signed record stores the version AND a full copy
// of the text the creator saw, so older signatures stay provable after the form changes.
// Have a lawyer review this text before launch.

export const CONSENT_VERSION = "2026-12-25.v6"; // v6: saved lives are limited by hours, and a note that screenshots can't be fully blocked. v5: last 3 lives are kept instead of 7 days. v4: one checkbox for the whole list (v3 is the pending policy-pages wording)

export type ConsentItem = { key: string; label: string };
export type ConsentSection = { title: string; intro: string; items: ConsentItem[] };

export const CONSENT_TITLE = "Streamfeet Creator Agreement and Consent";

export const CONSENT_INTRO =
  "Please read this whole list. Tick the one box at the end and type your full legal name to sign. " +
  "A copy of what you signed, with the date and time, is kept on record by Streamfeet.";

export const CONSENT_SECTIONS: ConsentSection[] = [
  {
    title: "1. Age and identity",
    intro: "Only verified adults can sell on Streamfeet.",
    items: [
      { key: "adult", label: "I am at least 18 years old and the age of majority where I live." },
      { key: "idCheck", label: "I will verify my identity with a government ID and a selfie, and I agree that my ID check is kept on record." },
    ],
  },
  {
    title: "2. Content guidelines",
    intro:
      "Everything you post must follow the Community Guidelines: you appear only as yourself, every person shown is a verified adult " +
      "who agreed to it, no stolen or AI-faked content of real people, nothing illegal, and no harassment of fans or other creators.",
    items: [
      { key: "owner", label: "I own all rights to every photo and live I post, and I let Streamfeet host, show and sell it for me." },
      { key: "onlyMe", label: "Only I appear in my content, unless the other person is also a verified Streamfeet creator who agreed to it." },
      { key: "noMinors", label: "I understand that content involving a minor, or anyone who did not consent, gets my account banned and reported to the authorities." },
      { key: "guidelines", label: "I have read and will follow the Community Guidelines. Streamfeet may review, remove or refuse any content, and suspend my account if I break them." },
      { key: "recording", label: "I agree that my lives are recorded and stay on my profile up to my plan's limit (3 hours in total on the free plan). When I go over, the oldest are deleted first." },
      { key: "screenshots", label: "I understand that screenshots and screen recording are against the rules during lives, but no website can fully block them." },
    ],
  },
  {
    title: "3. Pay and earnings",
    intro: "How you get paid for photo sales, paid-live tickets and gifts.",
    items: [
      { key: "split", label: "I keep 80% of every sale, ticket and gift. Streamfeet keeps 20% as its platform fee." },
      { key: "payout", label: "Earnings are held for 7 days before I can withdraw them. The minimum withdrawal is $20, sent to the payout method I choose." },
      { key: "chargebacks", label: "Refunds and chargebacks on my sales may be taken back from my earnings." },
      { key: "onPlatform", label: "I will only take payment from fans through Streamfeet, never outside the app." },
      { key: "taxes", label: "I am an independent creator, not an employee. I am responsible for my own taxes and will provide tax forms if asked." },
    ],
  },
];

/** The single checkbox under the list. */
export const CONSENT_AGREE_LABEL = "I have read and agree to every item in the list above.";

/** The boxes a creator must tick. One box covers the whole list, and the record says so. */
export const CONSENT_KEYS = ["agreeAll"];

/** The full form as plain text: stored with every signature so the exact wording is on record. */
export function consentText(): string {
  return [
    `${CONSENT_TITLE} (version ${CONSENT_VERSION})`,
    CONSENT_INTRO,
    ...CONSENT_SECTIONS.map((s) => [s.title, s.intro, ...s.items.map((i) => `- ${i.label}`)].join("\n")),
    `[ ] ${CONSENT_AGREE_LABEL}`,
  ].join("\n\n");
}

/** Label lookup for the dashboard. Item labels are for agreements signed before v4, when each item had its own box. */
export const CONSENT_LABELS: Record<string, string> = {
  ...Object.fromEntries(CONSENT_SECTIONS.flatMap((s) => s.items.map((i) => [i.key, i.label]))),
  agreeAll: CONSENT_AGREE_LABEL,
};

/** What was ticked, for the CEO tables: one box for the whole list, or a count for older per-item forms. */
export function consentSummary(boxes: Record<string, boolean> | null | undefined): string {
  if (boxes?.agreeAll) return "✓ agreed to all";
  const v = Object.values(boxes ?? {});
  const ticked = v.filter(Boolean).length;
  return `${v.length > 0 && ticked === v.length ? "✓ all " : ""}${ticked}/${v.length}`;
}
