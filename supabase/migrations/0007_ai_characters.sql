-- Sole Doll: AI Character Gallery (synthetic promotional characters owned by Manitech Corporation)
-- Completely separate from human creators: these are NOT profiles, cannot sell, message, go live or be
-- ID-verified, and their paperwork is NOT stored with performer consent (creator_consents).
-- Every new character starts on HOLD. An admin releases it only after recording provenance
-- (the generator output record or a license record) and with a SIGNED IP / commercial-use agreement on file.
-- Unsigned drafts can be filed but do not unlock release.

insert into storage.buckets (id, name, public) values
  ('ai-character-images','ai-character-images',false),        -- served through short signed links, only once released
  ('ai-character-agreements','ai-character-agreements',false) -- admins only
on conflict do nothing;

create table public.ai_characters (
  id uuid primary key default gen_random_uuid(),
  fictional_name text not null check (length(trim(fictional_name)) between 2 and 60),
  description text not null default '',
  owner_org text not null default 'Manitech Corporation',
  ai_generated boolean not null default true check (ai_generated),       -- always true: never a real person
  image_path text,                                                        -- in the private ai-character-images bucket
  image_sha256 text,
  allowed_uses text[] not null default '{gallery}'
    check (allowed_uses <@ array['gallery','banner','landing','demo']::text[]),
  status text not null default 'held' check (status in ('held','released','retired')),
  provenance_type text check (provenance_type in ('generator_output','license_record')),
  provenance_ref text,                   -- e.g. generation job/prompt id, or license number
  provenance_notes text,
  released_by uuid, released_at timestamptz,
  created_by uuid, created_at timestamptz not null default now(),
  constraint release_needs_provenance check (
    status <> 'released' or (provenance_type is not null and length(coalesce(provenance_ref,'')) > 0 and image_path is not null))
);
create index on public.ai_characters (status, created_at desc);

create table public.ai_character_agreements (
  id uuid primary key default gen_random_uuid(),
  character_id uuid references ai_characters(id) on delete restrict,   -- null = covers all Manitech characters
  agreement_type text not null default 'ip_commercial_use'
    check (agreement_type in ('ip_commercial_use','license','other')),
  title text not null,
  licensor text not null default 'Manitech Corporation',
  effective_date date,
  file_path text not null, file_name text not null, file_sha256 text not null, size_bytes integer not null,
  executed boolean not null default false,   -- signed by an authorized Manitech representative (unsigned drafts can be filed too)
  signed_by text,                            -- representative's name and title, when executed
  note text,
  uploaded_by uuid not null, uploaded_at timestamptz not null default now(),
  constraint executed_needs_signer check (not executed or length(coalesce(signed_by,'')) > 0)
);
create index on public.ai_character_agreements (character_id, uploaded_at desc);

alter table ai_characters enable row level security;
alter table ai_character_agreements enable row level security;
-- Public sees released characters only; admins see everything. All writes go through the server.
create policy "released ai characters are public" on ai_characters for select using (status = 'released' or is_admin());
create policy "admins read ai agreements" on ai_character_agreements for select using (is_admin());

-- Agreements are permanent records (reuses the append-only guard from 0006).
create trigger ai_agreements_no_update before update or delete on public.ai_character_agreements
  for each row execute function public.creator_consents_immutable();

-- Release / hold / retire. Release requires provenance, an image, and an agreement on file.
create or replace function public.set_ai_character_status(
  p_id uuid, p_status text, p_prov_type text default null, p_prov_ref text default null, p_notes text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() and auth.role() <> 'service_role' then raise exception 'admins only'; end if;
  if p_status = 'released' then
    if not exists (select 1 from ai_character_agreements where (character_id = p_id or character_id is null) and executed) then
      raise exception 'upload a signed (executed) IP / commercial-use agreement before releasing';
    end if;
    if p_prov_type is null or coalesce(trim(p_prov_ref),'') = '' then
      raise exception 'record provenance (generator output or license record) before releasing';
    end if;
    update ai_characters set status = 'released', provenance_type = p_prov_type, provenance_ref = trim(p_prov_ref),
      provenance_notes = p_notes, released_by = auth.uid(), released_at = now() where id = p_id;
  elsif p_status in ('held','retired') then
    update ai_characters set status = p_status where id = p_id;
  else
    raise exception 'unknown status';
  end if;
  if not found then raise exception 'character not found'; end if;
end $$;
revoke execute on function public.set_ai_character_status from anon;
