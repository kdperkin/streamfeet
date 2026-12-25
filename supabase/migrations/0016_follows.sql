-- 2026-12-25 (CEO): Follow button. Adds one table; nothing existing changes. Safe to run more than once.
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, creator_id),
  check (follower_id <> creator_id)
);
create index if not exists follows_creator_idx on public.follows (creator_id);
alter table public.follows enable row level security;

-- Is this someone the signed-in person may follow? (a creator, not banned, neither side blocked the other)
create or replace function public.can_follow(p_creator uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and exists (select 1 from profiles where id = p_creator and role = 'model' and not is_banned)
    and not is_blocked_between(auth.uid(), p_creator);
$$;

-- Who you follow is private to you; everyone else only sees a creator's total.
drop policy if exists "see own follows" on public.follows;
create policy "see own follows" on public.follows for select to authenticated using (follower_id = auth.uid());
drop policy if exists "follow creators" on public.follows;
create policy "follow creators" on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and public.can_follow(creator_id));
drop policy if exists "unfollow" on public.follows;
create policy "unfollow" on public.follows for delete to authenticated using (follower_id = auth.uid());
revoke all on public.follows from anon, authenticated;
grant select, insert, delete on public.follows to authenticated;
grant all on public.follows to service_role;

create or replace function public.follower_count(p_creator uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from follows where creator_id = p_creator;
$$;

-- Blocking someone ends the follow in both directions.
create or replace function public.unfollow_on_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from follows where (follower_id, creator_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  return new;
end $$;
drop trigger if exists unfollow_on_block on public.blocks;
create trigger unfollow_on_block after insert on public.blocks for each row execute function public.unfollow_on_block();

revoke execute on function public.can_follow(uuid), public.follower_count(uuid), public.unfollow_on_block() from public, anon, authenticated;
grant execute on function public.can_follow(uuid) to authenticated, service_role;
grant execute on function public.follower_count(uuid) to anon, authenticated, service_role;
