-- 2026-12-25 (CEO): Instagram-style settings (privacy, messages, notifications) + creator search.
-- Additive and independent of 0010/0011. No row in user_settings = the defaults below.

-- ============ SETTINGS (private to each person) ============
create table public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  show_in_search boolean not null default true,      -- creators only: listed on /search
  allow_dms text not null default 'everyone' check (allow_dms in ('everyone','customers','none')), -- who can START a chat
  read_receipts boolean not null default true,       -- others see "Seen"
  notify_messages boolean not null default true,     -- dot on the Messages button
  notify_live boolean not null default true,         -- dot on the Search button when a creator is live
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
create policy "own settings" on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.user_settings from anon;

-- Does this person let others see when they've read a message? Only for people who share a chat with them.
create or replace function public.shows_read_receipts(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select s.read_receipts from user_settings s where s.user_id = p_user), true)
    and exists (select 1 from conversations c where auth.uid() in (c.user_a, c.user_b) and p_user in (c.user_a, c.user_b));
$$;

-- ============ WHO CAN START A CHAT ============
-- Money changed hands between two people, in either direction.
create or replace function public.has_bought_between(x uuid, y uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from purchases b join photos p on p.id = b.photo_id where (b.buyer_id, p.model_id) in ((x, y), (y, x)))
      or exists (select 1 from stream_tickets t join streams s on s.id = t.stream_id where (t.user_id, s.model_id) in ((x, y), (y, x)))
      or exists (select 1 from gifts g join streams s on s.id = g.stream_id where (g.sender_id, s.model_id) in ((x, y), (y, x)));
$$;

-- Same as 0005, plus the other person's allow_dms choice. Chats that already exist stay open (block to stop one).
create or replace function public.start_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_id uuid; v_a uuid; v_b uuid; v_allow text;
begin
  if v_me is null or p_other is null or v_me = p_other then raise exception 'invalid'; end if;
  if is_blocked_between(v_me, p_other) then raise exception 'unavailable'; end if;
  if exists (select 1 from profiles where id in (v_me, p_other) and is_banned) then raise exception 'unavailable'; end if;
  if not exists (select 1 from profiles where id in (v_me, p_other) and role = 'model') then
    raise exception 'messages are between fans and creators'; end if;
  v_a := least(v_me, p_other); v_b := greatest(v_me, p_other);
  select id into v_id from conversations where user_a = v_a and user_b = v_b;
  if v_id is not null then return v_id; end if;
  select allow_dms into v_allow from user_settings where user_id = p_other;
  if v_allow = 'none' or (v_allow = 'customers' and not has_bought_between(v_me, p_other)) then
    raise exception 'dms_closed'; end if;
  insert into conversations (user_a, user_b) values (v_a, v_b) on conflict (user_a, user_b) do nothing;
  select id into v_id from conversations where user_a = v_a and user_b = v_b;
  return v_id;
end $$;

-- ============ CREATOR SEARCH ============
-- ID-verified creators only. Leaves out banned, hidden (show_in_search off) and blocked accounts.
-- Returns public profile fields only. Empty search = everyone, live creators first.
create or replace function public.search_creators(p_q text default '', p_live_only boolean default false, p_limit int default 40)
returns table (id uuid, handle text, display_name text, bio text, avatar_url text, live_id uuid, posts int)
language sql stable security definer set search_path = public as $$
  with q as (select lower(left(trim(leading '@' from trim(coalesce(p_q, ''))), 50)) as t)
  select p.id, p.handle, p.display_name, p.bio, p.avatar_url, l.id,
    (select count(*)::int from photos ph where ph.model_id = p.id and ph.status = 'approved')
  from profiles p cross join q
  left join lateral (select s.id from streams s where s.model_id = p.id and s.status = 'live' order by s.started_at desc limit 1) l on true
  left join user_settings us on us.user_id = p.id
  where p.role = 'model' and p.id_verification_status = 'verified' and p.content_consent_at is not null and not p.is_banned
    and coalesce(us.show_in_search, true)
    and (auth.uid() is null or not is_blocked_between(auth.uid(), p.id))
    and (not p_live_only or l.id is not null)
    and (q.t = '' or strpos(lower(p.handle), q.t) > 0 or strpos(lower(p.display_name), q.t) > 0 or strpos(lower(p.bio), q.t) > 0)
  order by (q.t <> '' and lower(p.handle) = q.t) desc,
    (q.t <> '' and (starts_with(lower(p.handle), q.t) or starts_with(lower(p.display_name), q.t))) desc,
    (l.id is not null) desc, p.created_at desc
  limit least(greatest(coalesce(p_limit, 40), 1), 100);
$$;

-- ============ WHO MAY CALL WHAT ============
revoke execute on function public.has_bought_between(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.shows_read_receipts(uuid), public.start_conversation(uuid) from public, anon;
grant execute on function public.shows_read_receipts(uuid), public.start_conversation(uuid) to authenticated, service_role;
revoke execute on function public.search_creators(text, boolean, int) from public;
grant execute on function public.search_creators(text, boolean, int) to anon, authenticated, service_role;
grant select, insert, update, delete on public.user_settings to authenticated, service_role;
