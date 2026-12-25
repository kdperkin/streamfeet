-- 2026-12-25 (CEO): Explore for everyone (creators, hashtags, posts), plus creators sharing, shouting out and tagging other creators.
-- Fans can browse all of it but can't share or tag. Needs 0016. Adds tables and functions; safe to run more than once.
-- The site works the same before this is applied: new parts stay hidden or empty.

-- ============ WORDS THAT ARE NEVER ALLOWED ============
-- Same list as lib/moderation.ts, checked here too so nobody can skip the app. Hashtags have no spaces, so they match on any part.
create or replace function public.unsafe_text(t text) returns boolean
language sql immutable set search_path = public as $$
  select lower(coalesce(t, '')) ~ '\m(minors?|underaged?|teens?|1[0-7]\s?y/?o)\M'
      or lower(coalesce(t, '')) ~ '\mschool\s?girls?\M'
      or lower(coalesce(t, '')) ~ '#[a-z0-9_]*(teen|minor|underage|school_?girl|jailbait|loli|young|child|kid|barely_?legal|1[0-7]_?y_?o)';
$$;

-- ============ HASHTAGS AND TAGGED CREATORS (read from the caption) ============
create table if not exists public.photo_hashtags (
  photo_id uuid not null references public.photos(id) on delete cascade,
  tag text not null check (tag ~ '^[a-z0-9_]{2,30}$'),
  primary key (photo_id, tag)
);
create index if not exists photo_hashtags_tag_idx on public.photo_hashtags (tag);

-- Own id as the key on purpose: a (photo_id, creator_id) key would make every "photos with their profile" read ambiguous.
create table if not exists public.photo_mentions (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  removed boolean not null default false,       -- the tagged creator took the tag off; it stays off
  created_at timestamptz not null default now(),
  unique (photo_id, creator_id)
);
create index if not exists photo_mentions_creator_idx on public.photo_mentions (creator_id, created_at desc);

create or replace function public.sync_photo_tags() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ids uuid[];
begin
  delete from photo_hashtags where photo_id = new.id;
  insert into photo_hashtags (photo_id, tag)
    select new.id, x.tag from (select distinct m[1] as tag from regexp_matches(lower(new.caption), '#([a-z0-9_]{2,30})(?![a-z0-9_])', 'g') m) x
    where not unsafe_text('#' || x.tag) limit 10;
  -- Only creators who can post, and never across a block
  select coalesce(array_agg(id), '{}') into v_ids from (
    select p.id from profiles p
    where p.handle in (select m[1] from regexp_matches(lower(new.caption), '(?:^|[^a-z0-9_.@])@([a-z0-9_]{3,24})(?![a-z0-9_])', 'g') m)
      and p.id <> new.model_id and can_publish(p.id) and not is_blocked_between(new.model_id, p.id)
    limit 10) x;
  delete from photo_mentions where photo_id = new.id and not removed and creator_id <> all (v_ids);
  insert into photo_mentions (photo_id, creator_id) select new.id, unnest(v_ids) on conflict (photo_id, creator_id) do nothing;
  return new;
end $$;
drop trigger if exists photos_sync_tags on public.photos;
create trigger photos_sync_tags after insert or update of caption on public.photos for each row execute function public.sync_photo_tags();
update public.photos set caption = caption; -- read the captions that already exist

-- ============ SHARES AND SHOUT-OUTS ============
create table if not exists public.creator_shares (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,  -- who shares
  target_id uuid not null references public.profiles(id) on delete cascade,   -- the creator getting the exposure
  photo_id uuid references public.photos(id) on delete cascade,               -- null = a shout-out for the creator
  note text not null default '' check (char_length(note) <= 200),
  removed boolean not null default false,       -- taken down after a report
  created_at timestamptz not null default now(),
  check (creator_id <> target_id)
);
create unique index if not exists creator_shares_post_once on public.creator_shares (creator_id, photo_id) where photo_id is not null;
create unique index if not exists creator_shares_shoutout_once on public.creator_shares (creator_id, target_id) where photo_id is null;
create index if not exists creator_shares_new_idx on public.creator_shares (created_at desc);
create index if not exists creator_shares_target_idx on public.creator_shares (target_id, created_at desc);
create index if not exists creator_shares_photo_idx on public.creator_shares (photo_id);

-- The only way to share. Verified creators only, so a fan account is refused here even without the app.
-- Sharing the same thing again changes the note.
create or replace function public.share_creator(p_photo uuid, p_target uuid, p_note text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_target uuid := p_target; v_note text := trim(coalesce(p_note, '')); v_id uuid;
begin
  if v_me is null or not can_publish(v_me) then raise exception 'creators only'; end if;
  if p_photo is not null then
    select model_id into v_target from photos where id = p_photo and status = 'approved';
  end if;
  if v_target is null or v_target = v_me or not can_publish(v_target) or is_blocked_between(v_me, v_target) then
    raise exception 'unavailable'; end if;
  if char_length(v_note) > 200 or unsafe_text(v_note) then raise exception 'note not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('share:' || v_me));
  select id into v_id from creator_shares where creator_id = v_me and photo_id is not distinct from p_photo and target_id = v_target;
  if v_id is not null then
    update creator_shares set note = v_note where id = v_id and not removed;
    if not found then raise exception 'unavailable'; end if;
    return v_id;
  end if;
  if (select count(*) from creator_shares where creator_id = v_me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'slow down'; end if;
  insert into creator_shares (creator_id, target_id, photo_id, note) values (v_me, v_target, p_photo, v_note) returning id into v_id;
  return v_id;
end $$;

-- A creator takes their name off someone else's post.
create or replace function public.untag_me(p_photo uuid) returns void
language sql security definer set search_path = public as $$
  update photo_mentions set removed = true where photo_id = p_photo and creator_id = auth.uid();
$$;

-- Blocking someone also ends the shares and tags between the two.
create or replace function public.unshare_on_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from creator_shares where (creator_id, target_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  update photo_mentions m set removed = true from photos p
    where p.id = m.photo_id and (p.model_id, m.creator_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  return new;
end $$;
drop trigger if exists unshare_on_block on public.blocks;
create trigger unshare_on_block after insert on public.blocks for each row execute function public.unshare_on_block();

-- ============ LIKES COUNT ============
-- photos.likes_count was never updated, so every real post showed 0 likes.
create or replace function public.count_photo_likes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.target_type = 'photo' then update photos set likes_count = likes_count + 1 where id = new.target_id; end if;
  if tg_op = 'DELETE' and old.target_type = 'photo' then update photos set likes_count = greatest(likes_count - 1, 0) where id = old.target_id; end if;
  return null;
end $$;
drop trigger if exists likes_count_photo on public.likes;
create trigger likes_count_photo after insert or delete on public.likes for each row execute function public.count_photo_likes();
update public.photos p set likes_count = (select count(*) from public.likes l where l.target_type = 'photo' and l.target_id = p.id);

-- ============ WHAT SHOWS FIRST ============
-- Newer posts, likes, shares by creators, creators you follow, and hashtags you've liked or shared before all push a post up.
-- p_tag = only posts with that hashtag.
create or replace function public.ranked_posts(p_tag text default null, p_limit int default 40) returns table (id uuid)
language sql stable security definer set search_path = public as $$
  with mine as (
    select distinct h.tag from photo_hashtags h where auth.uid() is not null and h.photo_id in (
      (select l.target_id from likes l where l.user_id = auth.uid() and l.target_type = 'photo' order by l.created_at desc limit 100)
      union (select s.photo_id from creator_shares s where s.creator_id = auth.uid() and s.photo_id is not null order by s.created_at desc limit 100)))
  select ph.id from photos ph join profiles p on p.id = ph.model_id
  where ph.status = 'approved' and not p.is_banned
    and (auth.uid() is null or not is_blocked_between(auth.uid(), ph.model_id))
    and (p_tag is null or exists (select 1 from photo_hashtags h where h.photo_id = ph.id and h.tag = lower(p_tag)))
  order by
    ln(1 + ph.likes_count + 4 * (select count(*) from creator_shares s where s.photo_id = ph.id and not s.removed))
    + 0.7 * least((select count(*) from photo_hashtags h join mine on mine.tag = h.tag where h.photo_id = ph.id), 3)
    + case when exists (select 1 from follows f where f.follower_id = auth.uid() and f.creator_id = ph.model_id) then 1 else 0 end
    - extract(epoch from now() - ph.created_at) / 86400 / 3 desc, ph.created_at desc
  limit least(greatest(coalesce(p_limit, 40), 1), 100);
$$;

-- Every hashtag in use, biggest first.
create or replace function public.list_tags(p_q text default '', p_limit int default 100) returns table (tag text, posts int)
language sql stable security definer set search_path = public as $$
  select h.tag, count(*)::int from photo_hashtags h join photos ph on ph.id = h.photo_id join profiles p on p.id = ph.model_id
  where ph.status = 'approved' and not p.is_banned and strpos(h.tag, lower(trim(leading '#' from trim(coalesce(p_q, ''))))) > 0
  group by h.tag order by count(*) desc, max(ph.created_at) desc
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;

-- ============ REPORTS ON SHARES ============
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('photo','stream','profile','comment','message','share'));
create or replace function public.auto_hide_on_severe_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reason in ('underage','non_consensual') then
    if new.target_type = 'photo' then update photos set status = 'removed' where id = new.target_id; end if;
    if new.target_type = 'stream' then update streams set status = 'removed' where id = new.target_id; end if;
    if new.target_type = 'share' then update creator_shares set removed = true where id = new.target_id; end if;
  end if;
  return new;
end $$;

-- ============ WHO MAY SEE AND DO WHAT ============
alter table public.photo_hashtags enable row level security;
alter table public.photo_mentions enable row level security;
alter table public.creator_shares enable row level security;
-- Tags are as visible as the post they are on.
drop policy if exists "tags follow the post" on public.photo_hashtags;
create policy "tags follow the post" on public.photo_hashtags for select using (exists (select 1 from public.photos p where p.id = photo_id));
drop policy if exists "mentions follow the post" on public.photo_mentions;
create policy "mentions follow the post" on public.photo_mentions for select using (not removed and exists (select 1 from public.photos p where p.id = photo_id));
drop policy if exists "shares readable" on public.creator_shares;
create policy "shares readable" on public.creator_shares for select using (not removed
  and (auth.uid() is null or not (public.is_blocked_between(auth.uid(), creator_id) or public.is_blocked_between(auth.uid(), target_id))));
-- Either side can take a share down: the one who shared, or the creator it is about.
drop policy if exists "take down shares" on public.creator_shares;
create policy "take down shares" on public.creator_shares for delete to authenticated using (auth.uid() in (creator_id, target_id));

revoke all on public.photo_hashtags, public.photo_mentions, public.creator_shares from anon, authenticated;
grant select on public.photo_hashtags, public.photo_mentions, public.creator_shares to anon, authenticated;
grant delete on public.creator_shares to authenticated;
grant all on public.photo_hashtags, public.photo_mentions, public.creator_shares to service_role;

revoke execute on function public.sync_photo_tags(), public.unshare_on_block(), public.count_photo_likes(), public.auto_hide_on_severe_report() from public, anon, authenticated;
revoke execute on function public.share_creator(uuid, uuid, text), public.untag_me(uuid) from public, anon;
grant execute on function public.share_creator(uuid, uuid, text), public.untag_me(uuid) to authenticated, service_role;
revoke execute on function public.ranked_posts(text, int), public.list_tags(text, int) from public;
grant execute on function public.ranked_posts(text, int), public.list_tags(text, int) to anon, authenticated, service_role;
