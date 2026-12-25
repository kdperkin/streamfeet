-- 2026-12-25 (CEO): creators get a free amount of posts + storage. More needs a Creator Pro subscription.
-- Needs 0010. Limits and price live in creator_plans, so changing them is one UPDATE, no deploy.

-- ============ PLANS ============
create table public.creator_plans (
  id text primary key check (id in ('free','pro')),
  price_cents int not null default 0 check (price_cents >= 0),
  max_posts int,                              -- null = no limit
  max_bytes bigint not null,
  paypal_plan_key text,                       -- '<sandbox|live>:<price_cents>' the PayPal plan was made for
  paypal_plan_id text                         -- created by the server on the first PayPal checkout
);
insert into public.creator_plans (id, price_cents, max_posts, max_bytes) values
  ('free', 0, 20, 250000000),                 -- 20 posts, 250 MB
  ('pro', 499, null, 5000000000);             -- $4.99 a month, no post limit, 5 GB (CEO chose 2026-12-25)
alter table public.creator_plans enable row level security;
create policy "plans readable" on public.creator_plans for select using (true);
revoke insert, update, delete, truncate on public.creator_plans from anon, authenticated;

-- ============ SUBSCRIPTIONS (written only by the server) ============
create table public.creator_subscriptions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('ccbill','paypal')),
  provider_sub_id text not null,
  status text not null check (status in ('active','cancelled','revoked')), -- cancelled = keeps Pro until period_end
  price_cents int not null,
  period_end timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_sub_id)
);
alter table public.creator_subscriptions enable row level security;
create policy "own subscription" on public.creator_subscriptions for select using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete, truncate on public.creator_subscriptions from anon, authenticated;

-- 3 days of grace on a renewal, so a late webhook doesn't lock a paying creator out.
create or replace function public.is_creator_pro(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from creator_subscriptions s where s.user_id = p_user and (
    (s.status = 'active' and s.period_end + interval '3 days' > now())
    or (s.status = 'cancelled' and s.period_end > now())));
$$;

-- Start or renew. Safe to call twice. Returns false when a different subscription is already running.
create or replace function public.set_creator_pro(p_user uuid, p_provider text, p_sub text, p_price int, p_end timestamptz) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into creator_subscriptions as s (user_id, provider, provider_sub_id, status, price_cents, period_end)
    values (p_user, p_provider, p_sub, 'active', p_price, p_end)
  on conflict (user_id) do update set provider = excluded.provider, provider_sub_id = excluded.provider_sub_id,
    status = 'active', price_cents = excluded.price_cents, period_end = excluded.period_end, updated_at = now()
  where (s.provider_sub_id = excluded.provider_sub_id and (s.status = 'active' or excluded.period_end > s.period_end))
     or (s.provider_sub_id <> excluded.provider_sub_id and not is_creator_pro(p_user));
  return exists (select 1 from creator_subscriptions where user_id = p_user and provider = p_provider and provider_sub_id = p_sub);
end $$;

-- ============ HOW MUCH A CREATOR IS USING ============
-- Size comes from storage itself, not from the browser. Files of deleted posts stop counting once they only
-- exist for buyers or an open safety report.
create or replace function public.media_kept_for_others(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from photos ph where ph.storage_path = p_path and ph.status = 'removed' and (
    exists (select 1 from purchases pu where pu.photo_id = ph.id)
    or exists (select 1 from reports r where r.target_type = 'photo' and r.target_id = ph.id)));
$$;

create or replace function public.creator_usage(p_user uuid) returns table (posts int, bytes bigint)
language sql stable security definer set search_path = public as $$
  select
    (select count(*)::int from photos where model_id = p_user and status in ('pending_review','approved')),
    (select coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint from storage.objects o
      where o.bucket_id in ('photos','previews') and o.name like p_user::text || '/%'
        and not (o.bucket_id = 'photos' and media_kept_for_others(o.name)));
$$;

-- What the app shows the signed-in creator.
create or replace function public.my_creator_plan() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('pro', pl.id = 'pro', 'posts', u.posts, 'bytes', u.bytes, 'maxPosts', pl.max_posts, 'maxBytes', pl.max_bytes,
    'proPriceCents', pro.price_cents, 'proMaxPosts', pro.max_posts, 'proMaxBytes', pro.max_bytes,
    'provider', s.provider, 'status', s.status, 'periodEnd', s.period_end)
  from creator_usage(auth.uid()) u
  join creator_plans pl on pl.id = case when is_creator_pro(auth.uid()) then 'pro' else 'free' end
  join creator_plans pro on pro.id = 'pro'
  left join creator_subscriptions s on s.user_id = auth.uid();
$$;

-- ============ ENFORCEMENT (database, so it can't be skipped from the browser) ============
-- 1) No new files once the plan is full.
create or replace function public.has_upload_room() returns boolean
language sql stable security definer set search_path = public as $$
  select (pl.max_posts is null or u.posts < pl.max_posts) and u.bytes < pl.max_bytes
  from creator_usage(auth.uid()) u
  join creator_plans pl on pl.id = case when is_creator_pro(auth.uid()) then 'pro' else 'free' end;
$$;
drop policy if exists "models upload own photos" on storage.objects;
create policy "models upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id in ('photos','previews') and (storage.foldername(name))[1] = auth.uid()::text
              and public.can_publish(auth.uid()) and public.has_upload_room());

-- 2) A post is only saved if everything, including the file just uploaded, fits.
create or replace function public.enforce_creator_plan() returns trigger
language plpgsql security definer set search_path = public as $$
declare u record; pl creator_plans;
begin
  if new.status not in ('pending_review','approved') then return new; end if;
  if tg_op = 'UPDATE' and (old.status in ('pending_review','approved') or auth.uid() is distinct from new.model_id) then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.model_id::text, 11)); -- two uploads at once can't both take the last spot
  select * into u from creator_usage(new.model_id);
  select * into pl from creator_plans where id = case when is_creator_pro(new.model_id) then 'pro' else 'free' end;
  if pl.max_posts is not null and u.posts >= pl.max_posts then raise exception 'plan_full_posts'; end if;
  if u.bytes > pl.max_bytes then raise exception 'plan_full_storage'; end if;
  return new;
end $$;
create trigger photos_enforce_plan before insert or update of status on public.photos
  for each row execute function public.enforce_creator_plan();

-- 3) A post must point at a file in the creator's own folder (0010 lets the owner of a post open its file).
alter table public.photos add constraint photos_own_folder check (storage_path like model_id::text || '/%');

-- ============ FREEING UP SPACE ============
-- Creators may delete their own files, except ones a live post uses, a buyer paid for, or a report needs.
create or replace function public.can_delete_media(p_bucket text, p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(p_path, '/', 1) = auth.uid()::text and p_bucket in ('photos','previews')
    and not exists (select 1 from photos where status <> 'removed' and case p_bucket when 'photos' then storage_path else preview_path end = p_path)
    and not (p_bucket = 'photos' and media_kept_for_others(p_path));
$$;
create policy "creators see own files" on storage.objects for select to authenticated
  using (bucket_id in ('photos','previews') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "creators delete own unused files" on storage.objects for delete to authenticated
  using (public.can_delete_media(bucket_id, name));

-- ============ WHO MAY CALL WHAT ============
revoke execute on function public.is_creator_pro(uuid), public.set_creator_pro(uuid, text, text, int, timestamptz), public.creator_usage(uuid),
  public.media_kept_for_others(text), public.enforce_creator_plan() from public, anon, authenticated;
revoke execute on function public.my_creator_plan(), public.has_upload_room(), public.can_delete_media(text, text) from public, anon;
grant execute on function public.is_creator_pro(uuid), public.set_creator_pro(uuid, text, text, int, timestamptz), public.creator_usage(uuid) to service_role;
grant execute on function public.my_creator_plan(), public.has_upload_room(), public.can_delete_media(text, text) to authenticated;
grant all on public.creator_plans, public.creator_subscriptions to service_role;
