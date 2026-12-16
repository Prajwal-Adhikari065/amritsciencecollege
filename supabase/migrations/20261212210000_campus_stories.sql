create table public.campus_stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null default '' check (char_length(author_name) <= 100),
  author_avatar_path text,
  author_role text not null default 'Student' check (author_role in ('Student', 'Staff')),
  content text not null default '' check (char_length(content) <= 5000),
  audience text not null default 'everyone' check (audience in ('everyone', 'friends')),
  media_path text,
  media_url text,
  media_provider text check (media_provider is null or media_provider in ('supabase', 'cloudinary')),
  media_type text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (content <> '' or media_path is not null),
  check ((media_path is null) = (media_type is null)),
  check (media_path is null or media_path like (author_id::text || '/%')),
  check (author_avatar_path is null or author_avatar_path = (author_id::text || '/avatar')),
  check (media_path is null or media_provider is not null),
  check (media_url is null or media_provider = 'cloudinary'),
  check (media_provider is distinct from 'cloudinary' or (
    audience = 'everyone' and media_path is not null and media_url is not null
  )),
  check (media_provider is distinct from 'supabase' or (
    audience = 'friends' and media_path is not null and media_url is null
  )),
  check (expires_at > created_at)
);

create index campus_stories_active_feed_idx
  on public.campus_stories (expires_at, created_at desc);
create index campus_stories_author_feed_idx
  on public.campus_stories (author_id, expires_at, created_at desc);

alter table public.campus_stories enable row level security;
revoke all on public.campus_stories from public, anon, authenticated;
grant all on public.campus_stories to service_role;
