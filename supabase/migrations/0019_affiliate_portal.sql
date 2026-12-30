begin;
create table public.affiliate_members (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  enabled boolean not null default true
);
create table public.affiliate_links (
  code text primary key check (code ~ '^[a-z0-9][a-z0-9_-]{2,39}$'),
  owner_id uuid not null references public.affiliate_members on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index affiliate_owner on public.affiliate_links(owner_id);
create table public.affiliate_referrals (
  person uuid primary key references auth.users(id) on delete cascade,
  code text not null references public.affiliate_links on delete cascade,
  joined timestamptz not null default now()
);
create index affiliate_code on public.affiliate_referrals(code);
alter table public.affiliate_members enable row level security;
alter table public.affiliate_links enable row level security;
alter table public.affiliate_referrals enable row level security;
revoke all on public.affiliate_members, public.affiliate_links, public.affiliate_referrals from public, anon, authenticated;
grant select on public.affiliate_members, public.affiliate_links, public.affiliate_referrals to service_role;
grant insert, update(active) on public.affiliate_links to service_role;

-- Capture only on account creation. Subsequent profile/metadata edits never change attribution.
create schema if not exists affiliate_private;
revoke all on schema affiliate_private from public, anon, authenticated;
create function affiliate_private.capture_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ->> 'sf_ref' is not null then
    insert into public.affiliate_referrals(person,code)
    select new.id,l.code from public.affiliate_links l
    join public.affiliate_members a using(owner_id)
    join public.profiles p on p.id=a.owner_id
    where l.code = new.raw_user_meta_data ->> 'sf_ref'
      and l.active and a.enabled and not p.is_banned and a.owner_id <> new.id
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function affiliate_private.capture_signup() from public, anon, authenticated;
create trigger affiliate_new_account after insert on auth.users
for each row execute function affiliate_private.capture_signup();

-- Called only by the authenticated server page. No customer IDs or contact details returned.
create function public.affiliate_overview(member uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_agg(jsonb_build_object(
    'code',l.code,'active',l.active,'people',coalesce((
      select jsonb_agg(jsonb_build_object(
        'handle',p.handle,'joined',r.joined,'creator',p.role='model',
        'cents',coalesce((select sum(e.amount_cents) from public.earnings e
          where e.model_id=r.person and e.created_at >= r.joined),0)
      ) order by r.joined desc)
      from public.affiliate_referrals r
      join public.profiles p on p.id=r.person
      where r.code=l.code and p.role in ('buyer','model')
    ),'[]'::jsonb)
  ) order by l.created_at desc)
  from public.affiliate_links l join public.affiliate_members a using(owner_id)
  join public.profiles owner_profile on owner_profile.id=a.owner_id
  where l.owner_id=member and a.enabled and not owner_profile.is_banned
$$;
revoke all on function public.affiliate_overview(uuid) from public, anon, authenticated;
grant execute on function public.affiliate_overview(uuid) to service_role;
commit;
