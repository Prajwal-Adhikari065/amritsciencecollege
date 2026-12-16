alter table public.profiles
  add column username text;

update public.profiles
set username = coalesce(
  nullif(
    left(
      trim(both '_' from regexp_replace(
        lower(display_name),
        '[^a-z0-9]+',
        '_',
        'g'
      )),
      20
    ),
    ''
  ),
  'student'
) || '_' || substr(id::text, 1, 8)
where username is null;

alter table public.profiles
  alter column username set default ('student_' || substr(gen_random_uuid()::text, 1, 8)),
  alter column username set not null,
  add constraint profiles_username_format_check
    check (username ~ '^[a-z0-9][a-z0-9_.]{2,29}$');

create unique index profiles_username_lower_unique
  on public.profiles (lower(username));

grant update (username) on public.profiles to authenticated;

alter table public.campus_posts
  add column author_username text not null default '' check (char_length(author_username) <= 30),
  add column author_verified boolean not null default false,
  add column author_joined_at timestamptz,
  add column author_college text not null default '' check (char_length(author_college) <= 150),
  add column location text not null default '' check (char_length(location) <= 150),
  add column audio_label text not null default '' check (char_length(audio_label) <= 150);

update public.campus_posts posts
set author_username = profiles.username,
    author_verified = profiles.student_verification_status = 'verified',
    author_joined_at = profiles.created_at,
    author_college = coalesce(profiles.college, '')
from public.profiles profiles
where profiles.id = posts.author_id;

create table public.campus_post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  position integer not null check (position between 0 and 4),
  media_path text not null,
  media_url text,
  media_provider text not null check (media_provider in ('supabase', 'r2', 'cloudinary')),
  media_type text not null check (media_type in (
    'image/jpeg', 'image/png', 'image/webp',
    'video/mp4', 'video/webm', 'video/quicktime'
  )),
  created_at timestamptz not null default now(),
  unique (post_id, position),
  check (media_url is null or media_provider in ('r2', 'cloudinary')),
  check (media_provider <> 'cloudinary' or media_url is not null),
  check (media_provider <> 'supabase' or media_url is null)
);

create index campus_post_media_post_idx
  on public.campus_post_media (post_id, position);

insert into public.campus_post_media (
  post_id, position, media_path, media_url, media_provider, media_type
)
select
  id,
  0,
  media_path,
  media_url,
  coalesce(media_provider, case when media_url is null then 'supabase' else 'cloudinary' end),
  media_type
from public.campus_posts
where media_path is not null
on conflict (post_id, position) do nothing;

alter table public.campus_post_comments
  add column parent_comment_id uuid references public.campus_post_comments (id) on delete cascade,
  add column likes_count integer not null default 0 check (likes_count >= 0);

create index campus_post_comments_parent_idx
  on public.campus_post_comments (post_id, parent_comment_id, created_at asc);

create table public.campus_post_comment_likes (
  comment_id uuid not null references public.campus_post_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index campus_post_comment_likes_user_idx
  on public.campus_post_comment_likes (user_id, created_at desc);

create function public.refresh_campus_post_comment_likes_count()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  affected_comment_id uuid;
begin
  if tg_op = 'DELETE' then
    affected_comment_id := old.comment_id;
  else
    affected_comment_id := new.comment_id;
  end if;

  update public.campus_post_comments
  set likes_count = (
    select count(*)::integer
    from public.campus_post_comment_likes
    where comment_id = affected_comment_id
  )
  where id = affected_comment_id;
  return null;
end;
$$;

create trigger campus_post_comment_likes_refresh_count
after insert or delete on public.campus_post_comment_likes
for each row execute function public.refresh_campus_post_comment_likes_count();

create table public.campus_saved_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create unique index campus_saved_collections_user_name_unique
  on public.campus_saved_collections (user_id, lower(name));

alter table public.campus_saved_posts
  add column collection_id uuid references public.campus_saved_collections (id) on delete set null;

create index campus_saved_posts_collection_idx
  on public.campus_saved_posts (collection_id, created_at desc);

create table public.campus_post_shares (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  message text not null default '' check (char_length(message) <= 500),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index campus_post_shares_recipient_idx
  on public.campus_post_shares (recipient_id, created_at desc);

create table public.campus_follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followed_id uuid not null references public.profiles (id) on delete cascade,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index campus_follows_followed_idx
  on public.campus_follows (followed_id, follower_id);

alter table public.campus_post_media enable row level security;
alter table public.campus_post_comment_likes enable row level security;
alter table public.campus_saved_collections enable row level security;
alter table public.campus_post_shares enable row level security;
alter table public.campus_follows enable row level security;

revoke all on public.campus_post_media from public, anon, authenticated;
revoke all on public.campus_post_comment_likes from public, anon, authenticated;
revoke all on public.campus_saved_collections from public, anon, authenticated;
revoke all on public.campus_post_shares from public, anon, authenticated;
revoke all on public.campus_follows from public, anon, authenticated;

grant all on public.campus_post_media to service_role;
grant all on public.campus_post_comment_likes to service_role;
grant all on public.campus_saved_collections to service_role;
grant all on public.campus_post_shares to service_role;
grant all on public.campus_follows to service_role;
