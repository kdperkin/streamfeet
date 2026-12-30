begin;
alter table public.affiliate_members
  add column fan_pass boolean not null default false,
  add column review_ids boolean not null default false;

-- Only trusted server calls can supply the current authenticated actor.
create function public.affiliate_pending(actor uuid)
returns table(submission uuid, handle text, submitted_at timestamptz, has_back boolean)
language sql stable security invoker set search_path='' as $$
  select v.id,p.handle,v.created_at,v.back_path is not null
  from public.affiliate_members a
  join public.profiles reviewer on reviewer.id=a.owner_id
  join public.affiliate_links l on l.owner_id=a.owner_id
  join public.affiliate_referrals r on r.code=l.code
  join public.profiles p on p.id=r.person
  join public.id_verifications v on v.user_id=p.id
  where a.owner_id=actor and a.enabled and a.review_ids
    and not reviewer.is_banned and reviewer.role='buyer' and reviewer.age_confirmed_at is not null
    and p.role='model' and not p.is_banned and p.id<>actor
    and v.status='submitted' and p.id_verification_status='pending'
  order by v.created_at
$$;

create function public.affiliate_decide(actor uuid, submission_id uuid, decision boolean,
  full_name text, dob date, kind text, digits text, expiry date, reason text)
returns void language plpgsql security invoker set search_path=public as $$
begin
  perform 1 from public.affiliate_members where owner_id=actor for share;
  perform 1 from public.id_verifications where id=submission_id for update;
  if decision is null or not exists(select 1 from public.affiliate_pending(actor) where submission=submission_id)
    then raise exception 'review unavailable'; end if;
  if decision and (nullif(trim(full_name),'') is null or dob is null or kind is null)
    then raise exception 'missing ID fields'; end if;
  perform public.review_id(submission_id,decision,full_name,dob,kind,digits,expiry,reason);
  update public.id_verifications set reviewer_id=actor where id=submission_id;
end $$;

create function public.submit_creator_documents(person uuid, front_file text, back_file text, selfie_file text)
returns void language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.profiles where id=person and role='model' and not is_banned
    and id_verification_status<>'verified' for update;
  if not found or exists(select 1 from public.id_verifications where user_id=person and status='submitted')
    then raise exception 'submission unavailable'; end if;
  insert into public.id_verifications(user_id,front_path,back_path,selfie_path)
    values(person,front_file,back_file,selfie_file);
  update public.profiles set id_verification_status='pending' where id=person;
end $$;

revoke all on function public.affiliate_pending(uuid), public.affiliate_decide(uuid,uuid,boolean,text,date,text,text,date,text),
  public.submit_creator_documents(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.affiliate_pending(uuid), public.affiliate_decide(uuid,uuid,boolean,text,date,text,text,date,text),
  public.submit_creator_documents(uuid,text,text,text) to service_role;
-- A stale CEO or affiliate tab cannot overwrite another review.
create function affiliate_private.guard_decision() returns trigger language plpgsql set search_path='' as $$
begin
  if old.status <> 'submitted' and new.status is distinct from old.status then
    raise exception 'already reviewed';
  end if;
  return new;
end $$;
create trigger guard_review before update of status on public.id_verifications
  for each row execute function affiliate_private.guard_decision();
commit;
