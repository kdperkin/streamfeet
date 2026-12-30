# Affiliate portal
Review in staging first. Apply supabase/migrations/0019_affiliate_portal.sql after 0018. Approve a dedicated non-admin profile by verified UUID via a trusted database operator. Never use a CEO account or shared credentials.

    insert into public.affiliate_members(owner_id) values ('<verified-profile-uuid>');
    -- To revoke without losing attribution:
    update public.affiliate_members set enabled=false where owner_id='<verified-profile-uuid>';

Visit /affiliate using the approved login. Create a link on the intended public domain. The /login?ref=code link opens registration with creator onboarding selected by default. Only new auth accounts with an active code at creation qualify. Existing accounts are never reassigned. Profiles appear after onboarding. Pausing a code preserves past referrals. No tracking cookie across visits. Deleted accounts are removed by cascade.

Commission is a reporting estimate only. Sum signed creator earnings after signup per person, round 20% to cents per person, then total. No payout, withdrawal, balance or creator split changes. Confirm funding, adjustments, data retention, signup disclosure and privacy approval before launch. Demos use local sample data only.

Test two separate approved profiles, an unapproved member, a banned member and a guest. Verify link creation, duplicate rejection, pause/resume, cross-account denial, email and OTP signup, preexisting login, profile completion, refunds and partial cents. Confirm no private contact or payment fields appear. Test regular signup without a code. For rollback revert the app and disable the signup trigger via a reviewed database change, retaining records.