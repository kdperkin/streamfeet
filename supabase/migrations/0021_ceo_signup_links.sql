begin;
-- Sign-up links made on the CEO dashboard. CEO logins have no profile, so the link stores which login made it.
alter table public.affiliate_links
  alter column owner_id drop not null,
  add column ceo_login text check (ceo_login in ('ceo','ceo2')),
  add constraint affiliate_links_one_owner check (num_nonnulls(owner_id, ceo_login) = 1);

-- Same rules as before for affiliates. CEO links only need to be active.
create or replace function affiliate_private.capture_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ->> 'sf_ref' is not null then
    insert into public.affiliate_referrals(person,code)
    select new.id,l.code from public.affiliate_links l
    left join public.affiliate_members a on a.owner_id=l.owner_id
    left join public.profiles p on p.id=a.owner_id
    where l.code = new.raw_user_meta_data ->> 'sf_ref' and l.active
      and (l.ceo_login is not null or (a.enabled and not p.is_banned and a.owner_id <> new.id))
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function affiliate_private.capture_signup() from public, anon, authenticated;
commit;
