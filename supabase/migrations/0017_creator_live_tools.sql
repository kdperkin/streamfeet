-- 2026-12-25 (CEO): TikTok-style creator tools for lives, and saved lives limited by hours instead of the 3 newest.
-- Needs 0011 and 0016. Safe to run more than once.

-- ============ LIVE SETTINGS (private to the creator) ============
create table if not exists public.live_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  who_can_comment text not null default 'everyone' check (who_can_comment in ('everyone','followers','none')),
  blocked_words text[] not null default '{}' check (cardinality(blocked_words) <= 100),
  gifts_on boolean not null default true,
  goal_gift text references public.gift_catalog(id),
  goal_count int check (goal_count between 1 and 10000),
  updated_at timestamptz not null default now()
);
alter table public.live_settings enable row level security;
drop policy if exists "own live settings" on public.live_settings;
create policy "own live settings" on public.live_settings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.live_settings from anon, authenticated;
grant select, insert, update on public.live_settings to authenticated;
grant all on public.live_settings to service_role;

-- Fans a creator trusts to mute people in every one of their lives. Written by the server.
create table if not exists public.live_moderators (
  creator_id uuid not null references public.profiles(id) on delete cascade,
  moderator_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (creator_id, moderator_id),
  check (creator_id <> moderator_id)
);
alter table public.live_moderators enable row level security;
drop policy if exists "creator sees own moderators" on public.live_moderators;
create policy "creator sees own moderators" on public.live_moderators for select to authenticated using (creator_id = auth.uid());
revoke all on public.live_moderators from anon, authenticated;
grant select on public.live_moderators to authenticated;
grant all on public.live_moderators to service_role;

-- Blocking someone also ends their moderator role.
create or replace function public.unmod_on_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from live_moderators where creator_id = new.blocker_id and moderator_id = new.blocked_id;
  return new;
end $$;
drop trigger if exists unmod_on_block on public.blocks;
create trigger unmod_on_block after insert on public.blocks for each row execute function public.unmod_on_block();

-- ============ GIFTS CAN BE SWITCHED OFF ============
-- Same as 0002 plus the gifts_on check.
create or replace function public.send_gift(p_stream uuid, p_gift text)
returns void language plpgsql security definer set search_path = public as $$
declare v_price int; v_model uuid; v_gift uuid; v_name text; v_fee numeric := 0.20;
begin
  select price_cents, name into v_price, v_name from gift_catalog where id = p_gift;
  select model_id into v_model from streams where id = p_stream and status = 'live';
  if v_price is null or v_model is null then raise exception 'invalid gift or stream'; end if;
  if v_model = auth.uid() then raise exception 'cannot gift yourself'; end if;
  if exists (select 1 from blocks where blocker_id = v_model and blocked_id = auth.uid()) then
    raise exception 'blocked'; end if;
  if exists (select 1 from live_settings where user_id = v_model and not gifts_on) then raise exception 'gifts off'; end if;
  update wallets set balance_cents = balance_cents - v_price
    where user_id = auth.uid() and balance_cents >= v_price;
  if not found then raise exception 'insufficient balance'; end if;
  insert into gifts (stream_id, sender_id, gift_id, amount_cents)
    values (p_stream, auth.uid(), p_gift, v_price) returning id into v_gift;
  insert into wallet_txns (user_id, kind, amount_cents, ref, note)
    values (auth.uid(), 'gift', -v_price, v_gift::text, 'Gift: ' || v_name);
  update streams set gifts_cents = gifts_cents + v_price where id = p_stream;
  insert into earnings (model_id, source, source_id, amount_cents)
    values (v_model, 'gift', v_gift, floor(v_price * (1 - v_fee)));
end $$;

-- ============ STATS FOR EVERY LIVE ============
alter table public.streams add column if not exists peak_viewers int not null default 0;
alter table public.streams add column if not exists comments_count int not null default 0;
-- Who watched, once per person per live. Only the server reads or writes this; creators see totals.
create table if not exists public.live_views (
  stream_id uuid not null references public.streams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (stream_id, user_id)
);
alter table public.live_views enable row level security;
revoke all on public.live_views from anon, authenticated;
grant all on public.live_views to service_role;

create or replace function public.my_lives(p_limit int default 30)
returns table (id uuid, title text, status text, started_at timestamptz, seconds int, access text, price_cents int, likes int,
  viewers int, peak_viewers int, comments int, new_followers int, gifts_cents int, gifters int, tickets int)
language sql stable security definer set search_path = public as $$
  select s.id, s.title, s.status, s.started_at,
    greatest(extract(epoch from coalesce(s.ended_at, case when s.status = 'live' then now() else s.started_at end) - s.started_at), 0)::int,
    s.access, s.price_cents, s.likes_count,
    (select count(*)::int from live_views v where v.stream_id = s.id), s.peak_viewers, s.comments_count,
    (select count(*)::int from follows f where f.creator_id = s.model_id and f.created_at between s.started_at and coalesce(s.ended_at, now())),
    s.gifts_cents, (select count(distinct g.sender_id)::int from gifts g where g.stream_id = s.id),
    (select count(*)::int from stream_tickets t where t.stream_id = s.id)
  from streams s where s.model_id = auth.uid() and s.status <> 'removed'
  order by s.started_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

-- ============ SAVED LIVES: HOURS INSTEAD OF THE 3 NEWEST ============
alter table public.creator_plans add column if not exists max_live_seconds int;
update public.creator_plans set max_live_seconds = case id when 'free' then 3 * 3600 else 10 * 3600 end where max_live_seconds is null;
alter table public.creator_plans alter column max_live_seconds set not null;

-- A creator's saved lives, newest first, with the running total of their length.
create or replace function public.saved_lives(p_user uuid default null) returns table (id uuid, model_id uuid, n bigint, total_seconds bigint)
language sql stable security definer set search_path = public as $$
  select s.id, s.model_id, row_number() over w,
    sum(greatest(extract(epoch from coalesce(s.ended_at, s.started_at) - s.started_at), 0)::bigint) over w
  from streams s
  where (p_user is null or s.model_id = p_user) and (s.status = 'ready' or (s.status = 'processing' and s.egress_id is not null))
  window w as (partition by s.model_id order by s.started_at desc, s.id rows unbounded preceding);
$$;

-- Over the limit: the oldest lives go first. The newest one always stays, even if it is longer than the limit on its own.
create or replace function public.expire_replays() returns int
language sql security definer set search_path = public as $$
  with x as (
    update streams s set status = 'expired'
    from saved_lives() l
    join lateral (select pl.max_live_seconds from creator_plans pl where pl.id = case when is_creator_pro(l.model_id) then 'pro' else 'free' end) pl on true
    where s.id = l.id and l.n > 1 and l.total_seconds > pl.max_live_seconds
    returning 1)
  select count(*)::int from x;
$$;

-- A creator deletes one of their own saved lives. The nightly job deletes the video (not while a safety report is open).
create or replace function public.delete_my_live(p_stream uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update streams set status = 'expired' where id = p_stream and model_id = auth.uid() and status in ('ready','processing');
  if not found then raise exception 'not your live'; end if;
end $$;

create or replace function public.my_creator_plan() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('pro', pl.id = 'pro', 'posts', u.posts, 'bytes', u.bytes, 'maxPosts', pl.max_posts, 'maxBytes', pl.max_bytes,
    'proPriceCents', pro.price_cents, 'proMaxPosts', pro.max_posts, 'proMaxBytes', pro.max_bytes,
    'liveSeconds', (select coalesce(max(total_seconds), 0) from saved_lives(auth.uid())), 'maxLiveSeconds', pl.max_live_seconds, 'proMaxLiveSeconds', pro.max_live_seconds,
    'provider', s.provider, 'status', s.status, 'periodEnd', s.period_end)
  from creator_usage(auth.uid()) u
  join creator_plans pl on pl.id = case when is_creator_pro(auth.uid()) then 'pro' else 'free' end
  join creator_plans pro on pro.id = 'pro'
  left join creator_subscriptions s on s.user_id = auth.uid();
$$;

-- ============ WHO MAY CALL WHAT ============
revoke execute on function public.unmod_on_block(), public.saved_lives(uuid), public.expire_replays() from public, anon, authenticated;
revoke execute on function public.my_lives(int), public.delete_my_live(uuid), public.my_creator_plan(), public.send_gift(uuid, text) from public, anon;
grant execute on function public.saved_lives(uuid), public.expire_replays() to service_role;
grant execute on function public.my_lives(int), public.delete_my_live(uuid), public.my_creator_plan(), public.send_gift(uuid, text) to authenticated;
