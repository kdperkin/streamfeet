-- 2026-12-19 (CEO): creators post photos AND videos, each free or with their own price;
-- the 3 most recent lives stay on the profile (instead of 7 days), each free or locked with a price.

-- ============ PHOTOS + VIDEOS, FREE OR PAID ============
alter table public.photos drop constraint if exists photos_price_cents_check;
alter table public.photos add constraint photos_price_cents_check check (price_cents = 0 or price_cents between 100 and 50000);
alter table public.photos add column if not exists media_type text not null default 'photo' check (media_type in ('photo','video'));

-- Who may open the full file: free posts (any signed-in user), buyers, the creator, admins.
create or replace function public.can_view_media(p_path text, p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from photos ph
    where ph.storage_path = p_path and ph.status = 'approved' and ph.price_cents = 0
  ) or exists (
    select 1 from photos ph where ph.storage_path = p_path and (
      ph.model_id = p_user or is_admin()
      or exists (select 1 from purchases pu where pu.photo_id = ph.id and pu.buyer_id = p_user))
  );
$$;
revoke execute on function public.can_view_media(text, uuid) from public, anon;
grant execute on function public.can_view_media(text, uuid) to authenticated;

-- Lets the app make short signed links with the viewer's own session (no server key needed).
drop policy if exists "view unlocked media" on storage.objects;
create policy "view unlocked media" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.can_view_media(name, auth.uid()));

-- ============ LAST 3 LIVES, FREE OR LOCKED ============
-- Creator changes a replay to free or paid (price $1-$100) after the live.
create or replace function public.set_stream_access(p_stream uuid, p_access text, p_price int default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_access not in ('free','paid') then raise exception 'access must be free or paid'; end if;
  if p_access = 'paid' and (p_price is null or p_price < 100 or p_price > 10000) then raise exception 'price must be $1 to $100'; end if;
  update streams set access = p_access, price_cents = case when p_access = 'paid' then p_price else null end
    where id = p_stream and model_id = auth.uid() and status in ('live','processing','ready');
  if not found then raise exception 'not your live'; end if;
end $$;
revoke execute on function public.set_stream_access(uuid, text, int) from public, anon;
grant execute on function public.set_stream_access(uuid, text, int) to authenticated;

-- Keep each creator's 3 newest replays; older ones expire (the cron route deletes the files).
create or replace function public.expire_replays() returns int
language sql security definer set search_path = public as $$
  with ranked as (
    select id, row_number() over (partition by model_id order by started_at desc) as rn
    from streams where status in ('ready','processing')),
  x as (
    update streams s set status = 'expired' from ranked r
    where s.id = r.id and r.rn > 3
    returning 1)
  select count(*)::int from x;
$$;

-- ============ UNLOCK A PHOTO/VIDEO WITH COINS ============
alter table public.wallet_txns drop constraint if exists wallet_txns_kind_check;
alter table public.wallet_txns add constraint wallet_txns_kind_check check (kind in ('topup','gift','refund','adjustment','ticket','unlock'));
create or replace function public.buy_photo_with_wallet(p_photo uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ph photos; v_fee numeric := 0.20; v_pur uuid;
begin
  select * into ph from photos where id = p_photo and status = 'approved';
  if ph.id is null then raise exception 'not available'; end if;
  if ph.price_cents = 0 or ph.model_id = auth.uid()
     or exists (select 1 from purchases where photo_id = p_photo and buyer_id = auth.uid()) then return; end if;
  if is_blocked_between(ph.model_id, auth.uid()) then raise exception 'unavailable'; end if;
  update wallets set balance_cents = balance_cents - ph.price_cents where user_id = auth.uid() and balance_cents >= ph.price_cents;
  if not found then raise exception 'insufficient balance'; end if;
  insert into purchases (buyer_id, photo_id, amount_cents, processor_txn_id)
    values (auth.uid(), p_photo, ph.price_cents, 'wallet:' || p_photo || ':' || auth.uid()) returning id into v_pur;
  insert into wallet_txns (user_id, kind, amount_cents, ref, note)
    values (auth.uid(), 'unlock', -ph.price_cents, 'unlock:' || p_photo || ':' || auth.uid(), 'Unlocked ' || ph.media_type);
  insert into earnings (model_id, source, source_id, amount_cents) values (ph.model_id, 'photo', v_pur, floor(ph.price_cents * (1 - v_fee)));
end $$;
revoke execute on function public.buy_photo_with_wallet(uuid) from public, anon;
grant execute on function public.buy_photo_with_wallet(uuid) to authenticated;
