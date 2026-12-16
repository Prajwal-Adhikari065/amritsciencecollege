alter table public.campus_posts
  add column if not exists media_url text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'campus_posts_public_media_url_audience_check'
      and conrelid = 'public.campus_posts'::regclass
  ) then
    alter table public.campus_posts
      add constraint campus_posts_public_media_url_audience_check
      check (media_url is null or (audience = 'everyone' and media_path is not null));
  end if;
end;
$$;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'public-post-images',
  'public-post-images',
  true,
  26214400,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
