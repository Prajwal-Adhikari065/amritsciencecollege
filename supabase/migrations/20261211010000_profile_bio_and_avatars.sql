alter table public.profiles
  add column bio text not null default ''
    check (char_length(bio) <= 150),
  add column avatar_path text
    check (avatar_path is null or avatar_path = (id::text || '/avatar'));

grant update (bio, avatar_path) on public.profiles to authenticated;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'profile-pictures',
  'profile-pictures',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public can view profile pictures" on storage.objects;
create policy "public can view profile pictures"
  on storage.objects for select to public
  using (bucket_id = 'profile-pictures');

