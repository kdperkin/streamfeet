// Creator consent form: one source of truth for the onboarding screen, the API and the CEO dashboard.
// Changing any wording? Bump CONSENT_VERSION. Every signed record stores the version AND a full copy
// of the text the creator saw, so older signatures stay provable after the form changes.
// Have a lawyer review this text before launch.

export const CONSENT_VERSION = "2026-12-12.v3"; // v3: free will / anti-trafficking, synthetic media, withdrawal, own-name payouts, law enforcement

export type ConsentItem = { key: string; label: string };
export type ConsentSection = { title: string; intro: string; items: ConsentItem[] };

export const CONSENT_TITLE = "Streamfeet Creator Agreement and Consent";

export const CONSENT_INTRO =
  "Please read this agreement. Tick every box and type your full legal name to sign. " +
  "A copy of what you signed, with the date and time, is kept on record by Streamfeet.";

export const CONSENT_SECTIONS: ConsentSection[] = [
  {
    title: "1. Age and identity",
    intro: "Only verified adults can sell on Streamfeet.",
    items: [
      { key: "adult", label: "I am at least 18 years old and the age of majority where I live." },
      { key: "idCheck", label: "I will verify my identity with a government ID and a selfie, and I agree that my ID check is kept on record." },
      { key: "freeWill", label: "I create content of my own free will. No one forces me, controls my account, or takes my earnings, and I can stop at any time." },
      { key: "oneAccount", label: "This account is only for me. I will not share my login or let anyone else post, go live or chat as me." },
    ],
  },
  {
    title: "2. Content guidelines",
    intro:
      "Everything you post must follow the Community Guidelines (see Policies at /legal): you appear only as yourself, every person shown is a verified adult " +
      "who agreed to it, no stolen or AI-faked content of real people, nothing illegal, and no harassment of fans or other creators.",
    items: [
      { key: "owner", label: "I own all rights to every photo and live I post, and I let Streamfeet host, show and sell it for me." },
      { key: "onlyMe", label: "Only I appear in my content, unless the other person is also a verified Streamfeet creator who agreed to it." },
      { key: "noMinors", label: "I understand that content involving a minor, or anyone who did not consent, gets my account banned and reported to the authorities." },
      { key: "guidelines", label: "I have read and will follow the Community Guidelines. Streamfeet may review, remove or refuse any content, and suspend my account if I break them." },
      { key: "noSynthetic", label: "I will not post deepfakes or AI-generated or AI-altered images of any real person, including other people's likeness. Any AI or edited content must follow the Community Guidelines and be disclosed." },
      { key: "recording", label: "I agree that my lives are recorded and kept on my profile for 7 days, then deleted." },
      { key: "withdraw", label: "I can delete my content at any time. I understand Streamfeet keeps my signed agreement and ID records as required by law even after I delete content or close my account." },
      { key: "lawEnforcement", label: "I understand Streamfeet may report illegal activity and share my records with law enforcement or payment processors when the law requires it or someone is at risk." },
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
      { key: "ownPayout", label: "My payout account is in my own legal name. Streamfeet will not pay a manager, agency or anyone else, and may hold payouts to check for fraud or money laundering." },
      { key: "taxes", label: "I am an independent creator, not an employee. I am responsible for my own taxes and will provide tax forms if asked." },
    ],
  },
];

export const CONSENT_KEYS = CONSENT_SECTIONS.flatMap((s) => s.items.map((i) => i.key));

/** The full form as plain text: stored with every signature so the exact wording is on record. */
export function consentText(): string {
  return [
    `${CONSENT_TITLE} (version ${CONSENT_VERSION})`,
    CONSENT_INTRO,
    ...CONSENT_SECTIONS.map((s) => [s.title, s.intro, ...s.items.map((i) => `[ ] ${i.label}`)].join("\n")),
  ].join("\n\n");
}

/** Label lookup for the dashboard. */
export const CONSENT_LABELS: Record<string, string> = Object.fromEntries(
  CONSENT_SECTIONS.flatMap((s) => s.items.map((i) => [i.key, i.label])),
);
