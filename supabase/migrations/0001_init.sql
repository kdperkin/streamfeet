-- Sole Doll: initial schema
-- Run with `supabase db push` or paste into the Supabase SQL editor.

create extension if not exists pg_cron;

-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  role text not null default 'buyer' check (role in ('buyer','model','admin')),
  birthdate date,                                   -- self-declared at signup (buyers + models)
  age_confirmed_at timestamptz,                     -- buyer 18+ attestation
  id_verification_status text not null default 'none'
    check (id_verification_status in ('none','pending','verified','rejected')),  -- models: government ID check
  id_verification_ref text,                         -- Veriff session id
  content_consent_at timestamptz,                   -- model agreed to ownership + consent terms
  payout_method text check (payout_method in ('paxum','bank_wire','ach','crypto_usdc')),
  payout_destination text,                          -- account/email/wallet for payouts (models)
  payouts_enabled boolean not null default false,
  is_banned boolean not null default false,
  created_at timestamptz not null default now(),
  constraint adult check (birthdate is null or birthdate <= (current_date - interval '18 years'))
);

-- A model can only publish once all three gates pass
create or replace function public.can_publish(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p
    where p.id = uid and p.role = 'model' and not p.is_banned
      and p.id_verification_status = 'verified'
      and p.content_consent_at is not null
  );
$$;

-- ============ PHOTOS FOR SALE ============
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references profiles(id) on delete cascade,
  storage_path text not null,          -- private bucket "photos"
  preview_path text,                   -- public bucket "previews" (blurred/watermarked)
  caption text not null default '',
  price_cents int not null check (price_cents between 100 and 50000),
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','rejected','removed')),
  likes_count int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.photos (status, created_at desc);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references profiles(id) on delete cascade,
  photo_id uuid not null references photos(id) on delete cascade,
  amount_cents int not null,
  processor_txn_id text,                -- CCBill transaction id
  created_at timestamptz not null default now(),
  unique (buyer_id, photo_id)
);

-- ============ LIVE STREAMS + 7-DAY REPLAYS ============
create table public.streams (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references profiles(id) on delete cascade,
  room_name text unique not null,
  title text not null default '',
  status text not null default 'live'
    check (status in ('live','processing','ready','expired','removed')),
  egress_id text,
  replay_path text,                    -- private bucket "replays"
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  expires_at timestamptz,              -- ended_at + 7 days, set when stream ends
  likes_count int not null default 0,
  gifts_cents int not null default 0
);
create index on public.streams (status, started_at desc);
create index on public.streams (expires_at);

-- ============ LIKES ============
create table public.likes (
  user_id uuid not null references profiles(id) on delete cascade,
  target_type text not null check (target_type in ('photo','stream')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);

-- Live "tap to like" is unlimited taps, so it is a counter, not a row per tap
create or replace function public.tap_like(p_stream uuid, p_taps int default 1)
returns void language sql security definer set search_path = public as $$
  update streams set likes_count = likes_count + least(greatest(p_taps,1),50)
  where id = p_stream and status = 'live';
$$;

-- ============ WALLET + GIFTS ============
create table public.wallets (
  user_id uuid primary key references profiles(id) on delete cascade,
  balance_cents int not null default 0 check (balance_cents >= 0)
);

create table public.gift_catalog (
  id text primary key,
  name text not null,
  emoji text not null,
  price_cents int not null
);
insert into public.gift_catalog values
  ('rose','Rose','🌹',100), ('polish','Nail Polish','💅',300),
  ('heels','Heels','👠',1000), ('crown','Crown','👑',2500), ('diamond','Diamond','💎',10000);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid not null references streams(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  gift_id text not null references gift_catalog(id),
  amount_cents int not null,
  created_at timestamptz not null default now()
);

-- Model earnings ledger: CCBill pays the platform, models are paid from here
create table public.earnings (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references profiles(id) on delete cascade,
  source text not null check (source in ('gift','photo')),
  source_id uuid not null,
  amount_cents int not null,
  transferred_at timestamptz,
  payout_ref text,
  created_at timestamptz not null default now()
);

create or replace function public.send_gift(p_stream uuid, p_gift text)
returns void language plpgsql security definer set search_path = public as $$
declare v_price int; v_model uuid; v_gift uuid; v_fee numeric := 0.20;
begin
  select price_cents into v_price from gift_catalog where id = p_gift;
  select model_id into v_model from streams where id = p_stream and status = 'live';
  if v_price is null or v_model is null then raise exception 'invalid gift or stream'; end if;
  if exists (select 1 from blocks where blocker_id = v_model and blocked_id = auth.uid()) then
    raise exception 'blocked'; end if;
  update wallets set balance_cents = balance_cents - v_price
    where user_id = auth.uid() and balance_cents >= v_price;
  if not found then raise exception 'insufficient balance'; end if;
  insert into gifts (stream_id, sender_id, gift_id, amount_cents)
    values (p_stream, auth.uid(), p_gift, v_price) returning id into v_gift;
  update streams set gifts_cents = gifts_cents + v_price where id = p_stream;
  insert into earnings (model_id, source, source_id, amount_cents)
    values (v_model, 'gift', v_gift, floor(v_price * (1 - v_fee)));
end $$;

-- ============ SAFETY: REPORTS + BLOCKS ============
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles(id) on delete set null,
  target_type text not null check (target_type in ('photo','stream','profile','comment')),
  target_id uuid not null,
  reason text not null check (reason in ('underage','non_consensual','stolen_content','harassment','spam','other')),
  details text not null default '',
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at timestamptz not null default now()
);

create table public.blocks (
  blocker_id uuid not null references profiles(id) on delete cascade,
  blocked_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

-- Underage / non-consensual reports pull content immediately pending review
create or replace function public.auto_hide_on_severe_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reason in ('underage','non_consensual') then
    if new.target_type = 'photo' then update photos set status = 'removed' where id = new.target_id; end if;
    if new.target_type = 'stream' then update streams set status = 'removed' where id = new.target_id; end if;
  end if;
  return new;
end $$;
create trigger reports_auto_hide after insert on public.reports
  for each row execute function public.auto_hide_on_severe_report();

-- ============ 7-DAY REPLAY EXPIRY ============
-- Marks replays expired. The /api/cron/expire-replays route deletes the video files.
create or replace function public.expire_replays() returns int
language sql security definer set search_path = public as $$
  with x as (
    update streams set status = 'expired'
    where status in ('ready','processing') and expires_at < now()
    returning 1)
  select count(*)::int from x;
$$;
select cron.schedule('expire-replays', '*/15 * * * *', $$select public.expire_replays()$$);

-- ============ ROW LEVEL SECURITY ============
alter table profiles enable row level security;
alter table photos enable row level security;
alter table purchases enable row level security;
alter table streams enable row level security;
alter table likes enable row level security;
alter table wallets enable row level security;
alter table gift_catalog enable row level security;
alter table gifts enable row level security;
alter table earnings enable row level security;
alter table reports enable row level security;
alter table blocks enable row level security;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create policy "profiles readable" on profiles for select using (not is_banned or id = auth.uid() or is_admin());
create policy "own profile insert" on profiles for insert with check (id = auth.uid() and role in ('buyer','model'));
-- verification / payout / ban columns are only changed by the server (service role)
create policy "own profile update" on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role in ('buyer','model'));
revoke update (id_verification_status, id_verification_ref, payout_method, payout_destination, payouts_enabled, is_banned, role)
  on profiles from authenticated;

create policy "approved photos readable" on photos for select
  using (status = 'approved' or model_id = auth.uid() or is_admin());
create policy "verified models upload" on photos for insert
  with check (model_id = auth.uid() and can_publish(auth.uid()) and status = 'pending_review');
create policy "models edit own" on photos for update using (model_id = auth.uid()) with check (model_id = auth.uid() and status <> 'approved');
create policy "admin moderates photos" on photos for update using (is_admin());

create policy "own purchases" on purchases for select using (buyer_id = auth.uid());

create policy "streams readable" on streams for select
  using (status in ('live','ready') or model_id = auth.uid() or is_admin());
-- streams are created/ended by the server (token route + LiveKit webhook)

create policy "own likes" on likes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own wallet" on wallets for select using (user_id = auth.uid());
create policy "catalog public" on gift_catalog for select using (true);
create policy "gifts on visible streams" on gifts for select using (true);
create policy "own earnings" on earnings for select using (model_id = auth.uid());
create policy "file reports" on reports for insert with check (reporter_id = auth.uid());
create policy "admin reads reports" on reports for select using (is_admin());
create policy "admin updates reports" on reports for update using (is_admin());
create policy "own blocks" on blocks for all using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- ============ STORAGE ============
insert into storage.buckets (id, name, public) values
  ('photos','photos',false), ('previews','previews',true), ('replays','replays',false)
  on conflict do nothing;

create policy "models upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id in ('photos','previews') and (storage.foldername(name))[1] = auth.uid()::text
              and public.can_publish(auth.uid()));
-- Full-res photos and replays are served through short-lived signed URLs from the server.

-- Realtime for live likes/gifts
alter publication supabase_realtime add table public.streams, public.gifts;
