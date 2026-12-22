// Public policy pages (/legal). One source of truth for the wording customers, creators and payment processors see.
// DRAFTS: have a lawyer who knows adult-content and payment-processor rules review this before launch.
// Fill in COMPANY below once; every page uses it. Fuller internal versions live in the project's records/compliance/ folder.

export const COMPANY = {
  legalName: "[COMPANY LEGAL NAME]",
  address: "[REGISTERED BUSINESS ADDRESS]",
  supportEmail: "[SUPPORT EMAIL]",
  abuseEmail: "[ABUSE / TRUST & SAFETY EMAIL]",
  lawEnforcementEmail: "[LAW ENFORCEMENT REQUESTS EMAIL]",
  complianceOfficer: "[COMPLIANCE OFFICER NAME]",
};

export const POLICIES_UPDATED = "2026-12-12";

export type PolicySection = { h: string; p?: string[]; list?: string[] };
export type Policy = { slug: string; title: string; summary: string; sections: PolicySection[] };

const C = COMPANY;

export const POLICIES: Policy[] = [
  {
    slug: "content-moderation",
    title: "Community Guidelines and Content Moderation",
    summary: "What can be posted on Streamfeet, how every photo is reviewed, and what happens when rules are broken.",
    sections: [
      { h: "Who can post", p: ["Only creators who passed our government ID and selfie check and signed the Creator Agreement can post photos or go live. Fans cannot upload content."] },
      { h: "Never allowed", list: [
        "Anyone under 18, anyone who looks like a minor, or anything that sexualizes minors (including costumes, role play or captions that suggest youth).",
        "Anyone who did not consent, including hidden-camera, leaked, stolen or \"revenge\" content.",
        "Anyone other than the creator, unless that person is also a verified Streamfeet creator who agreed to appear.",
        "Deepfakes or AI-generated or AI-altered images of real people.",
        "Violence, coercion, incapacitation, bodily harm, bestiality, incest, or anything illegal.",
        "Hate speech, threats, harassment, or sharing anyone's personal information.",
        "Asking for or taking payment outside Streamfeet, or offering in-person meetings or services.",
        "Spam, scams, impersonation and stolen or copyrighted content.",
      ] },
      { h: "How content is reviewed", list: [
        "Every photo is reviewed by a person before anyone can see it.",
        "Handles, bios, captions, live titles and messages pass an automatic filter for words linked to minors.",
        "Lives can be reported at any time. Lives are recorded and replays are deleted after 7 days.",
      ] },
      { h: "Reporting", p: [
        "Every photo, live and profile has a Report button. Reports that someone may be under 18, or that content was shared without consent, hide the content immediately while we review it.",
        `You can also email ${C.abuseEmail}, even without an account. See Report illegal content.`,
      ] },
      { h: "How fast we act", list: [
        "Under-18 and non-consent reports: hidden at once and reviewed within 24 hours.",
        "Requests to remove intimate images shared without consent: removed within 48 hours.",
        "All other reports and complaints: resolved within 7 business days.",
      ] },
      { h: "Enforcement", p: ["Depending on how serious it is, we remove the content and warn, suspend or ban the account. Child sexual abuse material, trafficking and non-consensual content lead to a permanent ban, frozen earnings and a report to the authorities."] },
      { h: "AI-generated characters", p: ["Streamfeet may show fictional AI-generated characters in its own promotions. They are always labeled \"AI-generated character\", are not real people and are not creators: they never sell content, message fans or go live."] },
      { h: "Appeals", p: [`If your content was removed or your account restricted, email ${C.supportEmail} within 30 days. A different reviewer answers within 7 business days. If you appear in content and want it removed, contact us at any time.`] },
    ],
  },
  {
    slug: "creator-verification-and-consent",
    title: "Creator ID Verification and Consent",
    summary: "How we check every creator's identity and age, and how creators give and withdraw consent.",
    sections: [
      { h: "ID check", list: [
        "Every creator uploads a photo of a valid government photo ID (front and back) and a selfie holding it.",
        "A trained reviewer checks that the ID is genuine, the face matches, the person is 18 or older, and the legal name matches their signature.",
        "ID images are stored privately and only our compliance team can see them.",
        "Creators cannot post, sell or go live until their ID is approved.",
      ] },
      { h: "Consent", list: [
        "Before posting, each creator signs the Streamfeet Creator Agreement and Consent by ticking every box themselves and typing their full legal name.",
        "We keep a permanent copy of the exact text they signed, with the date, time, IP address and device.",
        "Creators confirm they create content of their own free will, that no one else controls their account or earnings, and that only they appear in their content.",
        "Uploaded paper forms never replace the in-app signature.",
      ] },
      { h: "Withdrawing consent", p: [`Creators can delete their content at any time in Settings. Anyone who appears in content can ask for it to be removed by emailing ${C.abuseEmail}.`] },
    ],
  },
  {
    slug: "age-verification",
    title: "Age Verification",
    summary: "Streamfeet is for adults only. Here is how we check age for creators and fans.",
    sections: [
      { h: "Creators", p: ["Every creator, and anyone who appears in content, must pass a government ID and selfie check reviewed by a person before any content goes live."] },
      { h: "Fans and visitors", list: [
        "Every visitor must confirm they are 18 or older with their date of birth before seeing anything.",
        "Accounts require a date of birth showing the person is 18 or older.",
        "Payments go through CCBill or PayPal, which require a card or account in the payer's name.",
        "Accounts we suspect belong to a minor are suspended and checked.",
      ] },
      { h: "If you find a minor", p: [`Use the Report button and choose \"Person may be under 18\", or email ${C.abuseEmail}. The content is hidden immediately.`] },
    ],
  },
  {
    slug: "anti-trafficking",
    title: "Anti-Modern Slavery and Human Trafficking Statement",
    summary: "Our zero-tolerance commitment against trafficking, forced labor and exploitation.",
    sections: [
      { h: "Our commitment", p: [`${C.legalName} has zero tolerance for modern slavery, human trafficking, forced labor and sexual exploitation. Every creator must work of their own free will, control their own account, and receive their own earnings.`] },
      { h: "What we do", list: [
        "Verify the identity and age of every creator before they can post.",
        "Require every creator to confirm in writing that they act of their own free will and that no one controls their account or takes their earnings.",
        "Pay earnings only to an account in the creator's own verified legal name. No payouts to managers or agencies.",
        "Allow only one person per creator account.",
        "Train our team to spot warning signs, such as someone directing a creator, signs of fear, or shared payout details.",
        "Freeze accounts, preserve evidence and report to law enforcement when we suspect trafficking.",
      ] },
      { h: "Get help or report", p: [
        `Report a profile in the app or email ${C.abuseEmail}. You can stay anonymous.`,
        "US National Human Trafficking Hotline: 1-888-373-7888 (text 233733). If someone is in immediate danger, call 911 or your local emergency number.",
      ] },
    ],
  },
  {
    slug: "report-illegal-content",
    title: "Report CSAM, Non-Consensual or Illegal Content",
    summary: "How to report content involving a minor, content shared without consent, or anything illegal, and what we do next.",
    sections: [
      { h: "Zero tolerance", p: ["Child sexual abuse material, content involving anyone under 18, intimate images shared without consent (including deepfakes) and any illegal content are banned. Accounts involved are banned permanently."] },
      { h: "How to report", list: [
        "In the app: tap Report on the photo, live or profile and choose the reason.",
        `By email, with or without an account: ${C.abuseEmail}. Include the profile name or link. Do not send us copies of illegal images.`,
        "If you are in a photo or video you did not agree to, tell us and we will remove it within 48 hours.",
      ] },
      { h: "What we do", list: [
        "Reports that someone may be under 18, or that content was shared without consent, hide the content immediately.",
        "A trained reviewer looks at it within 24 hours.",
        "Child sexual abuse material is preserved as the law requires and reported to the National Center for Missing & Exploited Children (NCMEC). The account is banned and earnings are frozen.",
        "Non-consensual content is removed and the uploader is suspended or banned.",
      ] },
      { h: "Other places to report", list: [
        "NCMEC CyberTipline: report.cybertip.org or 1-800-843-5678.",
        "Take It Down (for images of you taken when you were under 18): takeitdown.ncmec.org.",
        "StopNCII.org (for adults whose intimate images were shared).",
      ] },
    ],
  },
  {
    slug: "law-enforcement",
    title: "Law Enforcement Guidelines",
    summary: "How Streamfeet works with police and how agencies can request information.",
    sections: [
      { h: "When we contact the authorities", list: [
        "Child sexual abuse material: reported to NCMEC's CyberTipline, which passes reports to law enforcement.",
        "Risk to someone's life or safety: we contact emergency services right away.",
        "Suspected trafficking, extortion or other serious crimes: we preserve evidence and report to the police or FBI.",
      ] },
      { h: "Requests from law enforcement", list: [
        `Send requests to ${C.lawEnforcementEmail} or by mail to ${C.legalName}, ${C.address}.`,
        "We disclose user information only with valid legal process (subpoena, court order or search warrant), except in emergencies involving a risk of death or serious injury.",
        "We preserve records for 90 days when we receive a valid preservation request.",
        "Requests must come from an official agency email address. We verify requests before responding.",
        "We may tell users about requests unless the law forbids it or it would put someone at risk.",
      ] },
      { h: "What we hold", p: ["Account and sign-in records, creator ID verification records, signed agreements, content we still hold (replays are deleted after 7 days unless preserved), messages, and purchase and payout records. Card numbers are held by our payment processors, not by Streamfeet."] },
    ],
  },
  {
    slug: "refunds-and-chargebacks",
    title: "Refunds, Chargebacks and Fraud",
    summary: "What you can buy, when you can get a refund, and how we prevent fraud.",
    sections: [
      { h: "What you buy", list: [
        "Wallet top-ups ($10 to $250) for gifts, photo unlocks, and paid live tickets ($1 to $100, including a 7-day replay).",
        "No subscriptions and no automatic rebilling.",
        "Payments are processed by CCBill or PayPal. We never see or store your card number.",
      ] },
      { h: "Refunds", p: [
        "Content is delivered instantly, so sales are final, except when content did not load, a paid live was cancelled, you were charged twice, the charge was not made by you, or we removed the content for breaking our rules shortly after you bought it.",
        `Email ${C.supportEmail} within 14 days of the charge. We reply within 2 business days. Refunds go back to your original payment method.`,
        "Wallet balances are for use on Streamfeet only and cannot be withdrawn as cash.",
      ] },
      { h: "Chargebacks", p: [
        "Please contact us before disputing a charge with your bank. It is usually faster.",
        "When a charge is refunded or disputed, access to the content is removed and the creator's share is taken back. Accounts that file false chargebacks are banned.",
      ] },
      { h: "Fraud prevention", list: [
        "We only grant what our payment processor confirms was paid.",
        "Top-ups are capped, and we watch for unusual spending, many cards on one account, and other signs of fraud.",
        "Creator earnings are held for 7 days and every payout is approved by a person.",
      ] },
    ],
  },
  {
    slug: "anti-money-laundering",
    title: "Anti-Money Laundering",
    summary: "How we keep Streamfeet from being used to move illegal money.",
    sections: [
      { h: "Our controls", list: [
        "Every creator who earns money is ID-verified.",
        "Creator earnings are held for 7 days, the minimum withdrawal is $20, and every payout is reviewed by a person.",
        "Payouts go only to an account in the creator's own verified legal name.",
        "We screen creators against government sanctions lists before paying them.",
        "Fans cannot withdraw wallet balances, and top-ups are capped.",
        "Payment outside Streamfeet is not allowed.",
      ] },
      { h: "Suspicious activity", p: ["We may hold payouts, ask for more information, close accounts, refund fans, and report suspicious activity to our payment processors and the authorities."] },
    ],
  },
];

export const getPolicy = (slug: string) => POLICIES.find((p) => p.slug === slug);
