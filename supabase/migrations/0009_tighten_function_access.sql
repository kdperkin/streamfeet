-- Streamfeet: tighten who can call database functions (applied to the live project 2026-12-08)
-- Logged-out visitors don't need these (the app only calls them for signed-in users or from the server):
revoke execute on function public.tap_like(uuid, int) from public, anon;
revoke execute on function public.has_stream_access(uuid, uuid) from public, anon;
revoke execute on function public.model_balance(uuid) from public, anon;
grant execute on function public.tap_like(uuid, int), public.has_stream_access(uuid, uuid), public.model_balance(uuid)
  to authenticated, service_role;
-- Payouts are settled by the server (/api/admin/moderate uses the service role), never by a user session:
revoke execute on function public.settle_payout(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.settle_payout(uuid, boolean, text) to service_role;

-- Left callable ON PURPOSE (the security advisor still lists them):
--   is_admin, can_publish, is_blocked_between: used inside row-level security policies, which run as the
--     visitor's own role. Revoking them would break public pages and uploads. They only return true/false.
--   review_id, set_ai_character_status: the admin pages call them with the admin's own login, and both
--     refuse anyone who isn't an admin (checked inside the function).
--   send_gift, send_message, start_conversation, mark_read, buy_ticket_with_wallet, request_payout:
--     signed-in user actions; each only acts as auth.uid().
