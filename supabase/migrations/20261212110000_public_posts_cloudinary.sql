alter table public.campus_posts
  add column if not exists media_url text,
  add column if not exists media_provider text;

alter table public.campus_posts
  drop constraint if exists campus_posts_media_provider_check;

alter table public.campus_posts
  add constraint campus_posts_media_provider_check
  check (
    media_provider is null
    or media_provider in ('supabase', 'r2', 'cloudinary')
  );

alter table public.campus_posts
  drop constraint if exists campus_posts_cloudinary_media_check;

alter table public.campus_posts
  add constraint campus_posts_cloudinary_media_check
  check (
    media_provider is distinct from 'cloudinary'
    or (
      audience = 'everyone' 
      and media_path is not null
      and media_url is not null
    )
  );
