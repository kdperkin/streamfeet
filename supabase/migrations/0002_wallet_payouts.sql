-- Sole Doll: fan wallet ledger + model withdrawals
-- Money flow:
--   Fan tops up wallet (CCBill)  -> credit_wallet()      -> wallet_txns +, wallets.balance +
--   Fan sends gift during live   -> send_gift()          -> wallet_txns -, earnings + (model 80%)
--   Fan buys photo (CCBill)      -> webhook              -> earnings + (model 80%)
--   Earnings are held 7 days (chargeback window), then become withdrawable
--   Model taps Withdraw          -> request_payout()     -> payouts row 'requested', earnings attached
--   Admin sends money (Paxum/ACH/wire/USDC) and marks paid in /admin

-- ---------- Fan wallet ledger ----------
create table public.wallet_txns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('topup','gift','refund','adjustment')),
  amount_cents int not null,                 -- + credit, - debit
  ref text unique,                           -- processor txn id / gift id (makes webhooks idempotent)
  note text not null default '',
  created_at timestamptz not null default now()
);
create index on public.wallet_txns (user_id, created_at desc);
alter table public.wallet_txns enable row level security;
create policy "own wallet txns" on wallet_txns for select using (user_id = auth.uid());

-- Called by the CCBill webhook (service role). Safe to call twice with the same ref.
create or replace function public.credit_wallet(p_user uuid, p_cents int, p_ref text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into wallet_txns (user_id, kind, amount_cents, ref, note)
    values (p_user, 'topup', p_cents, p_ref, 'Wallet top-up');
  insert into wallets (user_id, balance_cents) values (p_user, p_cents)
    on conflict (user_id) do update set balance_cents = wallets.balance_cents + excluded.balance_cents;
exception when unique_violation then
  null; -- already credited
end $$;
revoke execute on function public.credit_wallet from anon, authenticated;

-- Chargeback / refund of a top-up: claw back what's left
create or replace function public.reverse_topup(p_ref text)
returns void language plpgsql security definer set search_path = public as $$
declare t wallet_txns;
begin
  select * into t from wallet_txns where ref = p_ref and kind = 'topup';
  if not found then return; end if;
  insert into wallet_txns (user_id, kind, amount_cents, ref, note)
    values (t.user_id, 'refund', -t.amount_cents, p_ref || ':rev', 'Top-up reversed');
  update wallets set balance_cents = greatest(balance_cents - t.amount_cents, 0) where user_id = t.user_id;
exception when unique_violation then null;
end $$;
revoke execute on function public.reverse_topup from anon, authenticated;

-- ---------- Model earnings hold + payouts ----------
alter table public.earnings
  add column available_at timestamptz not null default (now() + interval '7 days'),
  add column payout_id uuid;
alter table public.earnings drop constraint if exists earnings_source_check;
alter table public.earnings add constraint earnings_source_check check (source in ('gift','photo','chargeback'));

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references profiles(id) on delete cascade,
  amount_cents int not null check (amount_cents > 0),
  method text not null,
  destination text not null,
  status text not null default 'requested' check (status in ('requested','paid','rejected')),
  processor_ref text,                         -- Paxum/bank/tx hash reference
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
alter table public.earnings add constraint earnings_payout_fk foreign key (payout_id) references payouts(id) on delete set null;
alter table public.payouts enable row level security;
create policy "own payouts" on payouts for select using (model_id = auth.uid() or is_admin());

-- Model balance: pending (in 7-day hold), available (can withdraw), in_payout, paid_total
create or replace function public.model_balance(p_model uuid default auth.uid())
returns table (pending_cents bigint, available_cents bigint, in_payout_cents bigint, paid_cents bigint)
language sql stable security definer set search_path = public as $$
  select
    coalesce(sum(e.amount_cents) filter (where e.payout_id is null and e.available_at > now()), 0),
    coalesce(sum(e.amount_cents) filter (where e.payout_id is null and e.available_at <= now()), 0),
    coalesce(sum(e.amount_cents) filter (where p.status = 'requested'), 0),
    coalesce(sum(e.amount_cents) filter (where p.status = 'paid'), 0)
  from earnings e left join payouts p on p.id = e.payout_id
  where e.model_id = p_model and (p_model = auth.uid() or is_admin());
$$;

-- Model taps Withdraw: moves everything available into one payout request
create or replace function public.request_payout()
returns uuid language plpgsql security definer set search_path = public as $$
declare v_amt int; v_prof profiles; v_id uuid; v_min int := 2000; -- $20 minimum
begin
  select * into v_prof from profiles where id = auth.uid();
  if v_prof.role <> 'model' or v_prof.is_banned then raise exception 'not allowed'; end if;
  if not v_prof.payouts_enabled or v_prof.payout_method is null then raise exception 'add payout details first'; end if;
  if exists (select 1 from payouts where model_id = auth.uid() and status = 'requested') then
    raise exception 'you already have a withdrawal in progress'; end if;
  select coalesce(sum(amount_cents),0) into v_amt from earnings
    where model_id = auth.uid() and payout_id is null and available_at <= now();
  if v_amt < v_min then raise exception 'minimum withdrawal is $20'; end if;
  insert into payouts (model_id, amount_cents, method, destination)
    values (auth.uid(), v_amt, v_prof.payout_method, v_prof.payout_destination) returning id into v_id;
  update earnings set payout_id = v_id
    where model_id = auth.uid() and payout_id is null and available_at <= now();
  return v_id;
end $$;

-- Admin marks a payout sent or rejects it (rejected money goes back to available)
create or replace function public.settle_payout(p_id uuid, p_paid boolean, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and auth.role() <> 'service_role' then raise exception 'admins only'; end if;
  if p_paid then
    update payouts set status = 'paid', paid_at = now(), processor_ref = p_ref where id = p_id and status = 'requested';
  else
    update payouts set status = 'rejected', processor_ref = p_ref where id = p_id and status = 'requested';
    update earnings set payout_id = null where payout_id = p_id;
  end if;
end $$;

-- ---------- Gifts now write to the fan ledger too ----------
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
