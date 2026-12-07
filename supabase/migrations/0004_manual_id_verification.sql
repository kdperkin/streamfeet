-- Sole Doll: manual ID + selfie verification (reviewed by an admin in /admin)
-- ID photos are sensitive: private bucket, no client access at all. The server uploads them and
-- admins view them through 5-minute signed URLs.

insert into storage.buckets (id, name, public) values ('id-docs','id-docs',false) on conflict do nothing;

create table public.id_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  front_path text not null,
  back_path text,
  selfie_path text not null,                 -- selfie holding the ID next to their face
  status text not null default 'submitted' check (status in ('submitted','approved','rejected')),
  -- filled in by the reviewer from the ID (record keeping)
  legal_name text,
  date_of_birth date,
  id_type text check (id_type in ('passport','drivers_license','national_id','other')),
  id_number_last4 text,
  id_expiry date,
  reject_reason text,
  reviewer_id uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.id_verifications (status, created_at);
alter table public.id_verifications enable row level security;
-- Creators can see their own status (not other people's); admins see all. Writes go through the server.
create policy "own verification" on id_verifications for select using (user_id = auth.uid() or is_admin());

-- Admin decision. Approval requires an 18+ date of birth read off the ID and an unexpired ID.
create or replace function public.review_id(
  p_id uuid, p_approve boolean, p_legal_name text default null, p_dob date default null,
  p_id_type text default null, p_last4 text default null, p_expiry date default null, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_reviewer uuid := auth.uid();
begin
  if not is_admin() and auth.role() <> 'service_role' then raise exception 'admins only'; end if;
  select user_id into v_user from id_verifications where id = p_id and status = 'submitted';
  if v_user is null then raise exception 'already reviewed'; end if;
  if p_approve then
    if p_legal_name is null or p_dob is null or p_id_type is null then raise exception 'fill in name, date of birth and ID type'; end if;
    if p_dob > current_date - interval '18 years' then raise exception 'under 18: cannot approve'; end if;
    if p_expiry is not null and p_expiry < current_date then raise exception 'ID is expired'; end if;
    update id_verifications set status = 'approved', legal_name = p_legal_name, date_of_birth = p_dob, id_type = p_id_type,
      id_number_last4 = p_last4, id_expiry = p_expiry, reviewer_id = v_reviewer, reviewed_at = now() where id = p_id;
    update profiles set id_verification_status = 'verified', id_verification_ref = p_id::text, birthdate = p_dob where id = v_user;
  else
    if coalesce(p_reason,'') = '' then raise exception 'give a reason so the creator can fix it'; end if;
    update id_verifications set status = 'rejected', reject_reason = p_reason, reviewer_id = v_reviewer, reviewed_at = now() where id = p_id;
    update profiles set id_verification_status = 'rejected' where id = v_user;
  end if;
end $$;
