-- Streamfeet: lock down database functions (applied to the live project 2026-12-08)
-- Postgres grants EXECUTE to PUBLIC by default, so the earlier "revoke ... from anon, authenticated"
-- left these callable by anyone (e.g. anyone could credit their own wallet). Server-only from now on.
revoke execute on function public.credit_wallet(uuid, int, text) from public, anon, authenticated;
revoke execute on function public.reverse_topup(text) from public, anon, authenticated;
revoke execute on function public.grant_ticket(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.expire_replays() from public, anon, authenticated;
revoke execute on function public.auto_hide_on_severe_report() from public, anon, authenticated;
grant execute on function public.credit_wallet(uuid, int, text) to service_role;
grant execute on function public.reverse_topup(text) to service_role;
grant execute on function public.grant_ticket(uuid, uuid, text) to service_role;
grant execute on function public.expire_replays() to service_role;

-- Signed-in-only actions: nobody logged out should call these.
revoke execute on function public.buy_ticket_with_wallet(uuid) from public, anon;
revoke execute on function public.send_gift(uuid, text) from public, anon;
revoke execute on function public.send_message(uuid, text) from public, anon;
revoke execute on function public.start_conversation(uuid) from public, anon;
revoke execute on function public.mark_read(uuid) from public, anon;
revoke execute on function public.request_payout() from public, anon;
revoke execute on function public.review_id(uuid, boolean, text, date, text, text, date, text) from public, anon;
revoke execute on function public.settle_payout(uuid, boolean, text) from public, anon;
revoke execute on function public.set_ai_character_status(uuid, text, text, text, text) from public, anon;
grant execute on function public.buy_ticket_with_wallet(uuid), public.send_gift(uuid, text), public.send_message(uuid, text),
  public.start_conversation(uuid), public.mark_read(uuid), public.request_payout(),
  public.review_id(uuid, boolean, text, date, text, text, date, text), public.settle_payout(uuid, boolean, text),
  public.set_ai_character_status(uuid, text, text, text, text) to authenticated, service_role;

alter function public.creator_consents_immutable() set search_path = public;
