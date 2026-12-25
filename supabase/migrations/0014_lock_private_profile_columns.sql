-- Privacy fix. Apply AFTER the code from the same pull request is live (older code reads profiles.*).
-- The "profiles readable" policy lets anyone read profile rows, and Supabase grants every column by default, so
-- payout details, birthdates and ID-check references were readable by anyone. Only public columns are readable now.
-- New columns on profiles are private until added here. The server key and definer functions are unaffected.
revoke select on public.profiles from anon, authenticated;
grant select (id, handle, display_name, bio, avatar_url, role, id_verification_status, content_consent_at, is_banned, created_at)
  on public.profiles to anon, authenticated;

-- Briefly added on the live database on 2026-12-25; payout_accounts (0013) replaced the need for it.
drop function if exists public.my_payout();
