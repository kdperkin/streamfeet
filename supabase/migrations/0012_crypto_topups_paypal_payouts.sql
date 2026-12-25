-- 2026-12-25 (CEO): fans can load coins with crypto (NOWPayments) and creators can be paid through PayPal.
-- Also moves payout accounts out of `profiles`, because profile rows are readable by everyone.

-- ============ CRYPTO TOP-UPS (written only by the server) ============
-- The amount to credit is stored here when checkout starts, so nothing in the browser or link can change it.
create table public.crypto_topups (
  id uuid primary key default gen_random_uuid(),          -- sent to NOWPayments as order_id
  user_id uuid not null references public.profiles(id) on delete cascade,
  cents int not null check (cents > 0),
  status text not null default 'waiting',                 -- NOWPayments' own payment status
  payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.crypto_topups (user_id, created_at desc);
alter table public.crypto_topups enable row level security;
create policy "own crypto topups" on public.crypto_topups for select using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete, truncate on public.crypto_topups from anon, authenticated;
grant all on public.crypto_topups to service_role;

-- ============ PRIVATE PAYOUT ACCOUNTS ============
create table public.payout_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  method text not null check (method in ('paxum','bank_wire','ach','crypto_usdc','paypal')),
  destination text not null,                              -- for PayPal: an email, or the account ID after "Connect PayPal"
  connected boolean not null default false,               -- true = PayPal itself confirmed the account
  updated_at timestamptz not null default now()
);
alter table public.payout_accounts enable row level security;
create policy "own payout account" on public.payout_accounts for select using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete, truncate on public.payout_accounts from anon, authenticated;
grant all on public.payout_accounts to service_role;

insert into public.payout_accounts (user_id, method, destination)
  select id, payout_method, payout_destination from public.profiles
  where payouts_enabled and payout_method is not null and payout_destination is not null
  on conflict do nothing;
update public.profiles set payout_destination = null where payout_destination is not null;
comment on column public.profiles.payout_destination is 'Unused since 0012: profiles are public. See payout_accounts.';

alter table public.profiles drop constraint if exists profiles_payout_method_check;
alter table public.profiles add constraint profiles_payout_method_check
  check (payout_method in ('paxum','bank_wire','ach','crypto_usdc','paypal'));

create or replace function public.save_payout_account(p_user uuid, p_method text, p_destination text, p_connected boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into payout_accounts (user_id, method, destination, connected) values (p_user, p_method, p_destination, p_connected)
    on conflict (user_id) do update set method = excluded.method, destination = excluded.destination,
      connected = excluded.connected, updated_at = now();
  update profiles set payout_method = p_method, payouts_enabled = true where id = p_user;
end $$;

-- ============ PAYOUTS: requested -> sending -> paid / rejected ============
-- 'sending' = handed to PayPal. It can't be marked paid, returned or sent again by hand, so nobody is paid twice.
alter table public.payouts drop constraint if exists payouts_status_check;
alter table public.payouts add constraint payouts_status_check check (status in ('requested','sending','paid','rejected'));

create or replace function public.model_balance(p_model uuid default auth.uid())
returns table (pending_cents bigint, available_cents bigint, in_payout_cents bigint, paid_cents bigint)
language sql stable security definer set search_path = public as $$
  select
    coalesce(sum(e.amount_cents) filter (where e.payout_id is null and e.available_at > now()), 0),
    coalesce(sum(e.amount_cents) filter (where e.payout_id is null and e.available_at <= now()), 0),
    coalesce(sum(e.amount_cents) filter (where p.status in ('requested','sending')), 0),
    coalesce(sum(e.amount_cents) filter (where p.status = 'paid'), 0)
  from earnings e left join payouts p on p.id = e.payout_id
  where e.model_id = p_model and (p_model = auth.uid() or is_admin());
$$;

create or replace function public.request_payout()
returns uuid language plpgsql security definer set search_path = public as $$
declare v_amt int; v_prof profiles; v_acct payout_accounts; v_id uuid; v_min int := 2000; -- $20 minimum
begin
  select * into v_prof from profiles where id = auth.uid() for update; -- two taps at once can't both withdraw
  if v_prof.id is null or v_prof.role <> 'model' or v_prof.is_banned then raise exception 'not allowed'; end if;
  select * into v_acct from payout_accounts where user_id = auth.uid();
  if v_acct.user_id is null or not v_prof.payouts_enabled then raise exception 'add payout details first'; end if;
  if exists (select 1 from payouts where model_id = auth.uid() and status in ('requested','sending')) then
    raise exception 'you already have a withdrawal in progress'; end if;
  select coalesce(sum(amount_cents),0) into v_amt from earnings
    where model_id = auth.uid() and payout_id is null and available_at <= now();
  if v_amt < v_min then raise exception 'minimum withdrawal is $20'; end if;
  insert into payouts (model_id, amount_cents, method, destination)
    values (auth.uid(), v_amt, v_acct.method, v_acct.destination) returning id into v_id;
  update earnings set payout_id = v_id
    where model_id = auth.uid() and payout_id is null and available_at <= now();
  return v_id;
end $$;

-- By hand (Paxum, bank, USDC, or PayPal sent from the PayPal site). Only touches payouts nobody has sent yet:
-- before 0012, returning an already paid payout put the money back in the creator's balance.
create or replace function public.settle_payout(p_id uuid, p_paid boolean, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and auth.role() <> 'service_role' then raise exception 'admins only'; end if;
  if p_paid then
    update payouts set status = 'paid', paid_at = now(), processor_ref = p_ref where id = p_id and status = 'requested';
  else
    update payouts set status = 'rejected', processor_ref = p_ref where id = p_id and status = 'requested';
    if found then update earnings set payout_id = null where payout_id = p_id; end if;
  end if;
end $$;

-- PayPal's answer about a payout the server sent. Safe to call twice.
create or replace function public.finish_paypal_payout(p_id uuid, p_paid boolean, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_paid then
    update payouts set status = 'paid', paid_at = now(), processor_ref = coalesce(p_ref, processor_ref)
      where id = p_id and method = 'paypal' and status = 'sending';
  else -- failed, blocked, refunded, or unclaimed for 30 days: PayPal gave the money back
    update payouts set status = 'rejected', paid_at = null, processor_ref = coalesce(p_ref, processor_ref)
      where id = p_id and method = 'paypal' and (status = 'sending' or (status = 'paid' and processor_ref like 'paypal:%'));
    if found then update earnings set payout_id = null where payout_id = p_id; end if;
  end if;
end $$;

-- ============ WHO MAY CALL WHAT ============
revoke execute on function public.save_payout_account(uuid, text, text, boolean), public.finish_paypal_payout(uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.save_payout_account(uuid, text, text, boolean), public.finish_paypal_payout(uuid, boolean, text)
  to service_role;
