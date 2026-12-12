-- Streamfeet: PayPal as a second payment processor (alongside CCBill).
-- Same ledger as CCBill: wallet_txns / purchases / stream_tickets / earnings. PayPal refs are stored as 'paypal:<capture id>'.

-- Tickets can now be paid via PayPal
alter table public.stream_tickets drop constraint if exists stream_tickets_paid_via_check;
alter table public.stream_tickets add constraint stream_tickets_paid_via_check check (paid_via in ('wallet','ccbill','paypal'));
create index if not exists stream_tickets_ref_idx on public.stream_tickets (ref);

-- grant_ticket gains p_via (which processor took the money). Old 3-arg version is replaced.
drop function if exists public.grant_ticket(uuid, uuid, text);
create or replace function public.grant_ticket(p_stream uuid, p_user uuid, p_ref text, p_via text default 'ccbill') returns void
language plpgsql security definer set search_path = public as $$
declare s streams;
begin
  if p_via not in ('ccbill','paypal') then raise exception 'bad processor'; end if;
  select * into s from streams where id = p_stream;
  if s.id is null then return; end if;
  insert into stream_tickets (stream_id, user_id, amount_cents, paid_via, ref) values (p_stream, p_user, s.price_cents, p_via, p_ref)
    on conflict do nothing;
  if found then
    insert into earnings (model_id, source, source_id, amount_cents) values (s.model_id, 'ticket', p_stream, floor(s.price_cents * 0.8));
  end if;
end $$;

-- Server-only (webhooks use the service role), same lock-down as 0008
revoke execute on function public.grant_ticket(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.grant_ticket(uuid, uuid, text, text) to service_role;
