-- Sole Doll: signed creator consent forms (kept for legal records)
-- One row per signature. Rows can never be edited or deleted (trigger below), and they survive
-- account deletion: user_id has no cascading foreign key, and the handle/name are copied in at signing.

create table public.creator_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,                       -- profiles.id at signing (no FK on purpose: record outlives the account)
  handle text not null,                        -- handle at signing
  signature_name text not null check (length(trim(signature_name)) >= 3),  -- typed full legal name
  form_version text not null,
  form_text text not null,                     -- exact wording the creator saw
  form_sha256 text not null,                   -- hash of form_text
  checkboxes jsonb not null,                   -- {"adult": true, "split": true, ...}
  all_accepted boolean not null check (all_accepted),
  ip_address text,
  user_agent text,
  signed_at timestamptz not null default now()
);
create index on public.creator_consents (signed_at desc);
create index on public.creator_consents (user_id, signed_at desc);

alter table public.creator_consents enable row level security;
-- Creators can read their own signatures; admins (CEO) read all. Inserts go through the server (service role).
create policy "own or admin reads consents" on creator_consents for select using (user_id = auth.uid() or is_admin());

-- Append-only: block every update and delete, for every role, including the service role.
create or replace function public.creator_consents_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'these records are permanent and cannot be changed or deleted';
end $$;
create trigger creator_consents_no_update before update or delete on public.creator_consents
  for each row execute function public.creator_consents_immutable();
create trigger creator_consents_no_truncate before truncate on public.creator_consents
  for each statement execute function public.creator_consents_immutable();

-- Which form version the creator's current consent is for (content_consent_at already exists in 0001).
alter table public.profiles add column if not exists consent_version text;

-- Security fix: the column-level REVOKE in 0001 has no effect on Supabase (the table-level UPDATE grant
-- still applies), so a signed-in user could mark themselves ID-verified or consented. This trigger makes
-- the gate columns server-only: users editing their own profile cannot set or change them.
create or replace function public.guard_profile_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.role() = 'service_role' or is_admin() or current_user in ('postgres','supabase_admin') then  -- SQL editor / migrations
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.id_verification_status := 'none'; new.id_verification_ref := null;
    new.content_consent_at := null; new.consent_version := null;
    new.payout_method := null; new.payout_destination := null; new.payouts_enabled := false;
    new.is_banned := false;
    return new;
  end if;
  if new.id_verification_status is distinct from old.id_verification_status
     or new.id_verification_ref is distinct from old.id_verification_ref
     or new.content_consent_at is distinct from old.content_consent_at
     or new.consent_version is distinct from old.consent_version
     or new.payout_method is distinct from old.payout_method
     or new.payout_destination is distinct from old.payout_destination
     or new.payouts_enabled is distinct from old.payouts_enabled
     or new.is_banned is distinct from old.is_banned then
    raise exception 'verification, consent, payout and ban fields can only be changed by Sole Doll';
  end if;
  return new;
end $$;
create trigger profiles_guard_columns before insert or update on public.profiles
  for each row execute function public.guard_profile_columns();

-- ============ UPLOADED SIGNED CONSENT PDFs (admin only) ============
-- The CEO can attach a creator's separately signed consent form (PDF) to their account.
-- These are stored for records only: an upload never ticks any box or marks anyone as consented.
-- Only the in-app signature (creator_consents above) unlocks posting.
insert into storage.buckets (id, name, public) values ('consent-docs','consent-docs',false) on conflict do nothing;

create table public.creator_consent_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,                       -- creator (no FK on purpose: record outlives the account)
  handle text not null,                        -- creator handle at upload
  file_path text not null,                     -- path in the private consent-docs bucket
  file_name text not null,
  file_sha256 text not null,
  size_bytes integer not null,
  note text,
  uploaded_by uuid not null,
  uploaded_at timestamptz not null default now()
);
create index on public.creator_consent_documents (user_id, uploaded_at desc);
alter table public.creator_consent_documents enable row level security;
create policy "admin reads consent documents" on creator_consent_documents for select using (is_admin());
create trigger consent_documents_no_update before update or delete on public.creator_consent_documents
  for each row execute function public.creator_consents_immutable();
create trigger consent_documents_no_truncate before truncate on public.creator_consent_documents
  for each statement execute function public.creator_consents_immutable();
