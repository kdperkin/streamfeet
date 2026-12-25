-- Privacy fix, step 1 of 2 (additive). Apply BEFORE deploying the code that uses it.
-- The signed-in person's own payout details, now that these columns are no longer readable from the table (0014).
create or replace function public.my_payout()
returns table (payout_method text, payout_destination text, payouts_enabled boolean)
language sql stable security definer set search_path = public as $$
  select p.payout_method, p.payout_destination, p.payouts_enabled from profiles p where p.id = auth.uid();
$$;
revoke execute on function public.my_payout() from public, anon;
grant execute on function public.my_payout() to authenticated;
