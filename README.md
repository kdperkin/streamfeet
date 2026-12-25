# Streamfeet — prototype

A mobile-first creator marketplace: verified models sell foot photos and go live from their phone with one button. Fans swipe a vertical feed, tap to like, unlock photos, and send gifts during lives. Every live is recorded and stays on the model's profile for **7 days**, then deletes itself.

## See it without installing anything

Clickable demo (sample data): https://claude.ai/artifact/YP5HSCXFqhaQUBfYqAeT9d. Its source is `demo-site/index.html`.

## Brand (Streamfeet, rebranded from Sole Doll on 2026-12-07)

- **Logo**: `public/brand/streamfeet-logo.png` / `.webp` (transparent background, used on the age gate, login and feed header through `components/Logo.tsx`). The original upload is in `docs/brand/streamfeet-logo-original.png`.
- **App icon / favicon**: a simplified square mark (play triangle + footprint) for small sizes: `public/brand/streamfeet-icon.svg`, `-192.png`, `-512.png`, plus `app/icon.svg`, `app/favicon.ico`, `app/apple-icon.png` and `app/manifest.ts` (Add to Home Screen).
- **Colors** (in `app/globals.css` and the demo): black background, white text, hot pink `#ff2eae` to purple `#9d31f7` gradient for headings and accents. Filled buttons use a darker gradient (`#d1067f` to `#7b2ff7`) so white text passes WCAG AA (5.2:1 or better). Live red is `#e0103f` (4.9:1 with white). Muted text `#a1a1b0` is 8.2:1 on black.
- **Screenshots**: `docs/screenshots/streamfeet/`. The older shots in `docs/screenshots/` show the Sole Doll look.
- Still named `sole-doll` on purpose: the project folder, `sole-doll-app.zip`, the age-gate storage key, and comments/messages inside already-applied database migrations (editing old migrations does not change a live database).
- Creator agreement text now says Streamfeet, so `CONSENT_VERSION` moved to `2026-12-07.v2`. Older signatures keep the exact text they signed.

## Try it in 2 minutes (demo mode, no accounts needed)

```bash
npm install
npm run dev
# open http://localhost:3000 on your computer, or http://<your-computer-ip>:3000 on your phone
```

With no keys in `.env.local`, the app runs on sample data:
- **Home**: swipe up/down. Double-tap a photo to like it. "Unlock" reveals it (no charge in demo).
- **Live tab / live cards**: tap anywhere to send hearts, the gift box to send gifts ($1 to $500).
- **+ button**: the model studio. Shows your camera, tap **GO LIVE**, tap **END**. (Demo shows your own camera only; nothing is broadcast.)
- **Profile**: Photos tab + "Lives (7 days)" tab with a countdown on each replay.
- **Wallet**: fan top-ups and history; model earnings, 7-day hold, and Withdraw.
- **/onboarding**: model setup (consent agreement, ID check, payout details).
- **/login**: create an account or log in (email + password, or a one-time email link; forgot password).
- **/settings** (Profile → Edit profile): profile photo, name, handle, bio; payout account (Paxum, ACH, wire, USDC); verification status; manage/delete photos; change password; log out.
- **/ceo**: ID checks, reports, withdrawals, photo review.

> Phone camera note: browsers only allow the camera on `https://` or `localhost`. To test Go Live on a real phone, deploy (see below) or use a tunnel such as `ngrok http 3000`.

## Accounts

1. Anyone creates an account at `/login` with email + password (Supabase Auth). If email confirmation is on in Supabase (Authentication → Providers → Email), they confirm first.
2. They land on `/onboarding` and pick **fan** or **creator**, with date of birth (18+).
3. Creators also sign the written creator agreement (below), upload their ID + a selfie holding it (manual review, below), and add a payout account. Until the ID is verified, the database blocks them from posting or going live.
4. Everything is editable later in `/settings`.

Paxum has no "connect" login for outside apps, so creators enter the email on their Paxum account and you pay to that email. Run `supabase/migrations/0003_profiles_avatars.sql` too (creates the profile-picture bucket).

## Manual ID + selfie verification

1. Creator opens `/verify` and takes 3 photos on their phone: ID front, ID back (optional for passports), and a selfie holding the ID.
2. Photos go to the private `id-docs` bucket. Nobody can load them from the browser; the creator's status becomes **In review**.
3. You open `/ceo` → **ID checks to review**. The photos open through 5-minute private links. Compare the face, check the ID looks real, then type in the legal name, date of birth, ID type, last 4 digits and expiry, and tap **Approve**, or pick a reason and **Reject**.
4. The database refuses to approve anyone under 18 or with an expired ID, records who reviewed it and when, and only then marks the creator verified. Rejected creators see the reason and can resubmit.

Run `supabase/migrations/0004_manual_id_verification.sql`. Tested on Postgres 16 (creators can't approve themselves, under-18 and expired IDs are refused, reviewing twice is refused).

Keep these records safe: they're what you'd show if asked to prove a creator's age. Decide a retention policy with a lawyer, and limit `/ceo` to people you trust.

## Creator agreement (signed consent, kept for legal records)

1. On `/onboarding` a creator reads the **Streamfeet Creator Agreement and Consent**: one list in three parts (age and identity, content guidelines, pay and earnings: 80/20 split, 7-day hold, $20 minimum, chargebacks, on-platform payments only, taxes) with **one checkbox** at the end that covers the whole list. They type their full legal name as a signature. The save button stays off until the box is ticked and the name is typed, and the server checks again.
2. Each signature is saved in `creator_consents`: creator id + handle, typed name, form version, **full text they saw** + its SHA-256, the ticked box, date/time, IP address and device. Until a creator has signed, the database blocks posting and going live.
3. **CEO dashboard:** `/ceo` shows the latest signatures; `/ceo/consents` lists all of them with **Download all (CSV)**; each record opens as a printable page (Print / save as PDF).
4. **Permanent:** the database refuses any edit, delete or wipe of these records, even by admins, and they stay after a creator deletes their account.
5. **Your own signed PDFs:** on `/ceo/consents` you can upload a creator's separately signed consent PDF (private `consent-docs` bucket, admins only, opened through 5-minute links, also permanent). An upload is stored for records only: it never ticks boxes or unlocks posting. The creator still signs in the app.
6. Changing the wording? Edit `lib/consent.ts` and bump `CONSENT_VERSION`; old signatures keep the text they signed. **Have a lawyer review the text before launch.**

Run `supabase/migrations/0006_creator_consents.sql`. Tested on Postgres 16: records can't be edited, deleted or truncated (even by the service role), creators see only their own, admins see all, unticked forms are refused, records survive account deletion. This migration also **fixes a security gap**: the column `REVOKE` in 0001 doesn't take effect on Supabase, so a signed-in user could mark themselves ID-verified or consented. A trigger now makes verification, consent, payout and ban fields server-only.

## Explore, hashtags and creators promoting creators

- **Explore** (`/search`, the 🔍 in the menu) is the same for fans, creators and signed-out visitors: the best posts, every creator, every hashtag, and who is live. `/tag/<name>` lists a hashtag's posts, `/p/<id>` opens one post.
- **Hashtags and tags** come from the caption: `#pedicure`, `@creator`. The database reads them when the post is saved. Only verified creators can be tagged, and they can remove the tag. Hashtags that hint at minors are never saved.
- **Sharing is for verified creators only**: they put another creator's post on their page or shout a creator out. Fans see shares but get no Share button, and the database refuses them too.
- **What shows first** (`ranked_posts`): newer posts, likes, shares, creators you follow, and hashtags you liked or shared before.
- Creators can do everything fans can (coins, gifts, unlocks, joining lives): `/dashboard?view=fan`.

Run `supabase/migrations/0018_explore_tags_shares.sql`. Until then the new parts stay hidden or empty.

## AI Character Gallery (Manitech Corporation)

A separate area for AI-generated promotional characters owned by Manitech Corporation. It is **not** part of the creator system and doesn't change it: real creators still sign the agreement and pass the ID check.

- **Not creators:** characters live in their own `ai_characters` table, not `profiles`. They can't sell, message, go live, be ID-verified or appear in the creator feed. The database forces `ai_generated = true`.
- **Public gallery** at `/ai-characters`: released characters only, each with an "AI-generated" tag and the line "Fictional character created with AI and owned by Manitech Corporation. Not a real person and not a Streamfeet creator." No buy or message buttons.
- **Promo use:** each character is cleared per use (gallery, promo banners, landing pages, app demos). `components/AiPromoBanner.tsx` shows banner-cleared characters (currently on the Live page); call `getReleasedCharacters("landing")` etc. for other placements.
- **Admin** at `/ceo/ai-characters`: add a character (image + fictional name), file **AI Character IP and Commercial Use Authorization Agreements** (private `ai-character-agreements` bucket, admins only, permanent, kept apart from creator consent forms), and release / hold / retire.
- **Hold until cleared:** every character starts on hold. Release needs (1) a **signed** agreement on file for that character or for all characters, with the signer's name and title, and (2) a provenance record: the generator output record (tool, account, job or prompt id, date) or a license record. Unsigned drafts can be filed but don't unlock release. Images sit in a private bucket and are only served once released.

Run `supabase/migrations/0007_ai_characters.sql`. Tested on Postgres 16: held characters are hidden from the public, release is refused without a signed agreement or provenance, non-admins can't release or read agreements, characters can't be marked non-AI, agreements can't be edited or deleted.

**Records on file** (project folder, outside the app): everything for the 11 Manitech characters is in `records/manitech/` (images, declarations, IP agreements, authorizations, verification records), with an index in `records/manitech/README.md`. As uploaded, all 11 IP agreements say "Execution pending" with blank signature lines, so the characters stay on hold until a signed copy and provenance are recorded.

## Mockup creators (demo only)

Demo mode and the clickable demo show 10 **fictional mockup creators** (`lib/demo-data.ts`: Rosie, Arch Queen, Sandy, Velvet, Maya Lynn, Jade, Brielle, Nina, Kayla, Luna) with invented names, handles and bios, initials avatars, and a grey **Mockup** tag. They're flagged `mockup: true` and never use photos of real people. They only exist in demo mode; the real app shows real creators who signed up, verified their ID and signed the agreement.

## Messages (Instagram-style DMs)

- **Inbox** tab lists chats newest first, bold with a pink dot when unread. Tap **Message** on any creator's profile to start one.
- Chats update live (Supabase Realtime) and show "Seen" when the other person has read your last message.
- Rules enforced in the database: chats are fan ↔ creator only (fans can't DM each other), blocked or banned users can't message, and a flood limit of 30 messages a minute. Text goes through the same filter as captions. **⋯** in a chat opens report / block.

## Free and paid lives

- On the Go Live screen the creator picks **Free** or **Paid** and sets their own price ($3 / $5 / $10 / $20 presets or any amount $1–$100). The screen shows what they keep (80%).
- Viewers of a paid live see a pay screen: **Join from wallet** (instant), **Pay by card** (CCBill) or **Pay with PayPal** (when PayPal keys are set). The server won't hand out a video token without a ticket, so the paywall can't be skipped.
- A ticket also unlocks that live's 7-day replay. Free lives and their replays stay free.
- Ticket money follows the same path as gifts: 80% to the creator's earnings, 7-day hold, then withdrawable.

Run `supabase/migrations/0005_messages_paid_lives.sql`. Tested on Postgres 16 (fan-to-fan DMs refused, outsiders can't post in a chat, blocked users can't message, paid live without a price refused, wallet ticket charges once, card ticket webhook credits once).

## How money moves

| Step | Who | What happens |
|---|---|---|
| Load wallet | Fan | Wallet tab → pick Card or PayPal → +$10 / $25 / $50 / $100 / $250 → checkout → the balance is credited once (safe if CCBill or PayPal retries). |
| Send gift in a live | Fan | Balance goes down, the gift shows on screen, the model earns 80%. |
| Join paid live | Fan | Pays the creator's price from wallet or by card → ticket (also unlocks the replay); creator earns 80%. |
| Unlock photo | Fan | Paid straight through CCBill or PayPal (not from the wallet); the model earns 80%. |
| Hold | System | Each earning is held 7 days so chargebacks can be taken back before money leaves. |
| Withdraw | Model | Wallet tab → Withdraw (minimum $20, one request at a time) → goes to the admin queue. |
| Send payout | You | `/ceo` → Withdrawals to send → pay it in Paxum / bank / USDC → tap **Mark paid** (or **Return to balance**). |
| Chargeback / refund | System | Photo access revoked and the model's share deducted; reversed top-ups are taken off the fan's balance. |

The database rules for all of this are in `supabase/migrations/0002_wallet_payouts.sql`. They were tested on Postgres 16: duplicate webhooks credit once, gifts fail without enough balance, withdrawals respect the hold and the $20 minimum, and only admins can mark payouts paid.

Later, once volume justifies it, payouts can be automated with Paxum's mass-payment API instead of paying by hand.

## How "go live" works

1. Model taps **+** → camera preview opens → taps **GO LIVE**.
2. `/api/livekit/token` checks the model is ID-verified and has accepted consent, creates a `streams` row, returns a LiveKit token, and starts a cloud recording (LiveKit Egress → `replays` bucket).
3. Viewers join with a watch-only token. Likes and gifts travel over LiveKit's data channel so everyone sees them instantly; they're also saved to the database.
4. Model taps **END** (or closes the app; the LiveKit webhook catches that). The stream gets `expires_at = ended + 7 days`.
5. When the recording finishes uploading, the webhook marks it `ready` and it appears on the profile.
6. Expiry is enforced three ways: profile queries hide anything past `expires_at`, a database job marks them `expired` every 15 minutes, and `/api/cron/expire-replays` (daily) deletes the video files.

## Going real: services to set up

Copy `.env.example` to `.env.local` and fill in. All of these have free tiers to start; nothing has been signed up for yet.

| Service | What it does here | Setup |
|---|---|---|
| **Supabase** | Sign-in (email link), database, photo + replay storage | Create a project → run `supabase/migrations/0001_init.sql` in the SQL editor → copy URL, anon key, service role key. Enable `pg_cron` under Database → Extensions first. |
| **LiveKit Cloud** | Phone live streaming + recording | Create a project → set `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` in Vercel (server env, not `NEXT_PUBLIC_`) → Settings → Webhooks → `https://YOUR-SITE/api/livekit/webhook`. Optional: fill the `RECORDINGS_S3_*` values for 7-day replays (Supabase Storage → S3 connection works). |
| **CCBill** | Photo sales + gift coin top-ups (adult-friendly processor) | Apply for a merchant account → create a FlexForm → fill `CCBILL_*` → Webhooks URL `https://YOUR-SITE/api/ccbill/webhook`. |
| **PayPal** | Second processor: wallet top-ups, photo unlocks, paid lives | See "PayPal setup" below. Buttons stay hidden until `PAYPAL_CLIENT_ID` + `PAYPAL_CLIENT_SECRET` are set. |
| **Veriff** (optional, later) | Automated ID check if manual review gets too slow | Code is ready in `app/api/verify-id`; fill `VERIFF_*` and point the creator flow to it. |
| **Vercel** | Hosting + daily replay cleanup (`vercel.json`) | Import the folder, paste env vars, deploy. Set `CRON_SECRET`. |

Make yourself an admin: in Supabase SQL editor, `update profiles set role = 'admin' where handle = 'yourhandle';`

## Creator Pro (more posts and storage)

Creators get a free amount of posts and storage. To add more they subscribe to **Creator Pro**, billed monthly by CCBill or PayPal. Page: `/creator-pro`. Run `supabase/migrations/0011_creator_pro.sql` (after 0010).

- Limits and price are rows in the `creator_plans` table. To change the price: `update creator_plans set price_cents = 1499 where id = 'pro';` New subscribers pay the new price; existing ones keep theirs.
- The database enforces the limits, so they can't be skipped. When Pro ends nothing is deleted; the creator just can't add posts while over the free limits.
- Deleting a post frees its space, unless a fan bought it or it was reported.
- CCBill: turn on the webhooks `RenewalSuccess`, `Cancellation`, `Expiration`, and allow 30-day recurring pricing on the FlexForm.
- PayPal: add the webhook events `BILLING.SUBSCRIPTION.ACTIVATED`, `.CANCELLED`, `.SUSPENDED`, `.EXPIRED` and `PAYMENT.SALE.COMPLETED`, `.REFUNDED`, `.REVERSED`. The PayPal plan is created by itself on the first checkout.

## PayPal setup

PayPal runs next to CCBill and writes to the same ledger (refs are stored as `paypal:<capture id>`). Fans are sent to PayPal, and when they approve, the server captures the payment, checks the amount PayPal reports, then credits the wallet / unlocks the photo / grants the ticket. Refunds and reversals take it back, like CCBill chargebacks.

1. Run `supabase/migrations/0009_paypal.sql` (lets tickets record `paypal`, adds the processor to `grant_ticket`).
2. developer.paypal.com → Apps & Credentials → **Sandbox** → your app → copy Client ID + Secret.
3. Same app → Webhooks → add `https://YOUR-SITE/api/paypal/webhook` with events `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED` → copy the webhook ID.
4. Vercel → Settings → Environment Variables (server only, never `NEXT_PUBLIC_`): `PAYPAL_MODE=sandbox`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`. Redeploy.
5. Test with a sandbox personal account (Sandbox → Accounts). When it works, repeat 2–4 on the **Live** tab and set `PAYPAL_MODE=live`.

Code: `lib/paypal.ts` (PayPal API), `lib/fulfill.ts` (shared with CCBill), `app/api/paypal/return`, `app/api/paypal/webhook`.

### Paying creators with PayPal

Run `supabase/migrations/0013_crypto_topups_paypal_payouts.sql` first. It also moves payout accounts out of the public `profiles` table into `payout_accounts`.

- Creators pick PayPal under Settings → Payout account and enter their PayPal email. In `/ceo` you send it from PayPal and tap **Mark paid**. This works with no extra setup.
- `PAYPAL_PAYOUTS=on` adds **Send with PayPal** in `/ceo`. PayPal must first enable Payouts for your business account, and the account needs a balance. Add the webhook events `PAYMENT.PAYOUTS-ITEM.*` and `PAYMENT.PAYOUTSBATCH.DENIED`. A payout PayPal couldn't deliver goes back to the creator's balance.
- `PAYPAL_CONNECT=on` adds **Connect PayPal** for creators. In the PayPal app turn on "Log in with PayPal", ask for the PayPal account ID, and set the return URL to `https://YOUR-SITE/api/paypal/connect/callback`. PayPal reviews this, which can take a few weeks.
- With `PAYPAL_MODE=sandbox` both stay off on the live site, so test money can't settle real earnings.

## NOWPayments setup (crypto top-ups)

Fans pick **Crypto** when they load coins and pay on NOWPayments' page. Coins arrive once the payment is `finished`, once per top-up, for the amount saved when checkout started. Short payments add no coins and are listed in `/ceo`.

1. Run migration 0013.
2. account.nowpayments.io: add a payout wallet, create an API key, and generate an IPN secret.
3. Vercel (server only): `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`. Redeploy. The webhook address is sent with every payment, so there is nothing to register.

## ⚠️ Before launch (important)

- **Payments.** Payments use CCBill, which accepts adult-adjacent merchants (Stripe restricts them). CCBill approval takes an application and review, and its high-risk fees are higher than standard card processing, so check their quote. Segpay is a drop-in alternative: all payment code is in `lib/payments.ts`, `app/api/checkout`, `app/api/ccbill/webhook`.
- **PayPal policy.** PayPal's Acceptable Use Policy lists "Mature Audience Content" (adult content delivered digitally, including web-cam) and marketplaces as needing PayPal's pre-approval, and its help pages ban sexually oriented digital content without it. Keep PayPal's written approval on file and make sure it names this app, digital photo sales, paid lives and the stored wallet. Without it PayPal can freeze the account and hold funds.
- **Paying models.** CCBill pays the platform. Each sale/gift writes the model's 80% share to the `earnings` table; models save payout details (Paxum, ACH, wire, USDC) in onboarding. Start with a weekly manual payout from that table, then automate (e.g. Paxum mass pay API). Collect W-9/W-8BEN tax forms from models before paying.
- **Age verification for viewers.** The 18+ gate is a self-declared date of birth. Several US states and the UK require stronger age assurance for adult sites. Get a lawyer's read on where you'll operate.
- **Record keeping.** If any content could be considered sexually explicit, US 18 U.S.C. §2257 record-keeping may apply. The schema stores the ID check record and every signed creator agreement (full text, signature, time, IP) for every model.
- **Moderation provider.** `lib/moderation.ts` has stubs. Until wired up, every photo waits for manual approval in `/ceo`. Add image scanning (e.g. Hive, AWS Rekognition) and CSAM hash matching (PhotoDNA / Thorn Safer) before opening sign-ups.
- **Terms, privacy policy, DMCA takedown process** pages still need writing.

## Safety features already built

- 18+ gate for every visitor; models must pass ID + selfie check and sign the written creator agreement before they can post or go live (enforced in the database, not just the UI).
- Report sheet on every photo, live and profile. "Under 18" and "non-consensual" reports hide the content instantly pending review.
- Block: blocked users can't watch that model's lives or send gifts.
- Text filter on titles, captions, bios. Admin queue at `/ceo`.
- Full-res photos sit in a private bucket; buyers see a blurred preview made on upload.
- Site is set to `noindex` until launch.

## Project layout

```
app/                    pages + API routes (Next.js App Router)
  page.tsx              swipe feed
  live/go/              one-button Go Live studio
  live/[id]/            watch a live, tap to like, gifts
  u/[handle]/           model profile: photos + 7-day replays
  onboarding/           18+, creator agreement, ID check, payouts
  inbox/                messages list + chat
  wallet/               fan balance + top-ups, model earnings + withdraw
  settings/             creator/fan account settings
  verify/               creator ID + selfie upload
  admin/                CEO dashboard; admin/consents = signed agreements + uploaded PDFs; admin/ai-characters
  ai-characters/        public AI Character Gallery (Manitech, AI-labeled)
  upload/  login/
  api/livekit/          token, end, webhook
  api/cron/             replay cleanup
  api/checkout, ccbill/, paypal/, payments   payments (CCBill + PayPal)
  api/messages, tickets, me, profile, auth/signout, report, block, like, gifts, photos, onboarding, verify-id (Veriff), payout-details, replay, admin
components/             UI pieces (Feed, LiveRoom, GoLive, GiftSheet, ReportSheet…)
lib/                    consent.ts (agreement text + version), config, data access, demo data, LiveKit/CCBill/PayPal/Supabase helpers, fulfill.ts (grants purchases for every processor), moderation hooks
supabase/migrations/    0001 schema + security + 7-day replay expiry, 0002 wallet + withdrawals, 0003 avatars, 0004 manual ID review, 0005 messages + paid lives, 0006 creator agreements + uploaded consent PDFs, 0007 AI characters + IP agreements, 0008 server-only functions, 0009 PayPal, 0010 videos + free posts, 0011 Creator Pro
docs/screenshots/       what the demo looks like
demo-site/              single-file clickable demo (published as the link above)
```

## Suggested next steps

1. Apply for a CCBill merchant account (takes days to weeks), and set up Supabase + LiveKit meanwhile.
2. Deploy to Vercel and test Go Live on your phone end to end.
3. Wire a moderation provider and write Terms / Privacy / DMCA pages.
4. Nice-to-haves later: live chat, follow + notifications when a model goes live, custom photo requests, model earnings dashboard.
