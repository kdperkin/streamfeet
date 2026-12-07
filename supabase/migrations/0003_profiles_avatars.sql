-- Sole Doll: profile pictures
insert into storage.buckets (id, name, public) values ('avatars','avatars',true) on conflict do nothing;
-- Uploads go through /api/profile/avatar (server checks size/type), so no direct client upload policy is needed.
