-- Sole Doll: direct messages + free/paid lives

-- =================== DIRECT MESSAGES ===================
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references profiles(id) on delete cascade,   -- always the smaller uuid
  user_b uuid not null references profiles(id) on delete cascade,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index on public.conversations (user_a, last_message_at desc);
create index on public.conversations (user_b, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, created_at);

alter table conversations enable row level security;
alter table messages enable row level security;
create policy "my conversations" on conversations for select using (auth.uid() in (user_a, user_b));
create policy "messages in my conversations" on messages for select using (
  exists (select 1 from conversations c where c.id = conversation_id and auth.uid() in (c.user_a, c.user_b)));
-- all writes go through the functions below

create or replace function public.is_blocked_between(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = x and blocked_id = y) or (blocker_id = y and blocked_id = x));
$$;

-- Open (or reuse) a chat. At least one side must be a creator, so fans can't spam each other.
create or replace function public.start_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_id uuid; v_a uuid; v_b uuid;
begin
  if v_me is null or p_other is null or v_me = p_other then raise exception 'invalid'; end if;
  if is_blocked_between(v_me, p_other) then raise exception 'unavailable'; end if;
  if exists (select 1 from profiles where id in (v_me, p_other) and is_banned) then raise exception 'unavailable'; end if;
  if not exists (select 1 from profiles where id in (v_me, p_other) and role = 'model') then
    raise exception 'messages are between fans and creators'; end if;
  v_a := least(v_me, p_other); v_b := greatest(v_me, p_other);
  insert into conversations (user_a, user_b) values (v_a, v_b) on conflict (user_a, user_b) do nothing;
  select id into v_id from conversations where user_a = v_a and user_b = v_b;
  return v_id;
end $$;

create or replace function public.send_message(p_conv uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); c conversations; v_id uuid; v_other uuid;
begin
  select * into c from conversations where id = p_conv;
  if c.id is null or v_me not in (c.user_a, c.user_b) then raise exception 'not your conversation'; end if;
  v_other := case when v_me = c.user_a then c.user_b else c.user_a end;
  if is_blocked_between(v_me, v_other) then raise exception 'unavailable'; end if;
  if exists (select 1 from profiles where id = v_me and is_banned) then raise exception 'unavailable'; end if;
  -- simple flood limit: 30 messages a minute
  if (select count(*) from messages where sender_id = v_me and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'slow down'; end if;
  insert into messages (conversation_id, sender_id, body) values (p_conv, v_me, trim(p_body)) returning id into v_id;
  update conversations set last_message_at = now() where id = p_conv;
  return v_id;
end $$;

create or replace function public.mark_read(p_conv uuid) returns void
language sql security definer set search_path = public as $$
  update messages set read_at = now()
  where conversation_id = p_conv and sender_id <> auth.uid() and read_at is null
    and exists (select 1 from conversations c where c.id = p_conv and auth.uid() in (c.user_a, c.user_b));
$$;

alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('photo','stream','profile','comment','message'));
alter publication supabase_realtime add table public.messages;

-- =================== FREE / PAID LIVES ===================
alter table public.streams
  add column access text not null default 'free' check (access in ('free','paid')),
  add column price_cents int check (price_cents between 100 and 10000);
alter table public.streams add constraint paid_needs_price check (access = 'free' or price_cents is not null);

create table public.stream_tickets (
  stream_id uuid not null references streams(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  amount_cents int not null,
  paid_via text not null check (paid_via in ('wallet','ccbill')),
  ref text,
  created_at timestamptz not null default now(),
  primary key (stream_id, user_id)
);
alter table stream_tickets enable row level security;
create policy "own tickets" on stream_tickets for select using (user_id = auth.uid());

alter table public.earnings drop constraint if exists earnings_source_check;
alter table public.earnings add constraint earnings_source_check check (source in ('gift','photo','chargeback','ticket'));
alter table public.wallet_txns drop constraint if exists wallet_txns_kind_check;
alter table public.wallet_txns add constraint wallet_txns_kind_check check (kind in ('topup','gift','refund','adjustment','ticket'));

create or replace function public.has_stream_access(p_stream uuid, p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from streams s where s.id = p_stream and (s.access = 'free' or s.model_id = p_user))
      or exists (select 1 from stream_tickets t where t.stream_id = p_stream and t.user_id = p_user)
      or is_admin();
$$;

-- Pay to join from the wallet. A ticket also unlocks that live's 7-day replay.
create or replace function public.buy_ticket_with_wallet(p_stream uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s streams; v_fee numeric := 0.20;
begin
  select * into s from streams where id = p_stream and status in ('live','ready');
  if s.id is null or s.access <> 'paid' then raise exception 'not a paid live'; end if;
  if s.model_id = auth.uid() or exists (select 1 from stream_tickets where stream_id = p_stream and user_id = auth.uid()) then return; end if;
  if is_blocked_between(s.model_id, auth.uid()) then raise exception 'unavailable'; end if;
  update wallets set balance_cents = balance_cents - s.price_cents where user_id = auth.uid() and balance_cents >= s.price_cents;
  if not found then raise exception 'insufficient balance'; end if;
  insert into stream_tickets (stream_id, user_id, amount_cents, paid_via) values (p_stream, auth.uid(), s.price_cents, 'wallet');
  insert into wallet_txns (user_id, kind, amount_cents, ref, note)
    values (auth.uid(), 'ticket', -s.price_cents, 'ticket:' || p_stream || ':' || auth.uid(), 'Paid live: ' || coalesce(nullif(s.title,''),'live'));
  insert into earnings (model_id, source, source_id, amount_cents) values (s.model_id, 'ticket', p_stream, floor(s.price_cents * (1 - v_fee)));
end $$;

-- Card payment for a ticket (called by the CCBill webhook, service role). Idempotent.
create or replace function public.grant_ticket(p_stream uuid, p_user uuid, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
declare s streams;
begin
  select * into s from streams where id = p_stream;
  if s.id is null then return; end if;
  insert into stream_tickets (stream_id, user_id, amount_cents, paid_via, ref) values (p_stream, p_user, s.price_cents, 'ccbill', p_ref)
    on conflict do nothing;
  if found then
    insert into earnings (model_id, source, source_id, amount_cents) values (s.model_id, 'ticket', p_stream, floor(s.price_cents * 0.8));
  end if;
end $$;
revoke execute on function public.grant_ticket from anon, authenticated;
