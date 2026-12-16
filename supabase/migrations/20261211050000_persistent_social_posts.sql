create table public.campus_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null default '' check (char_length(author_name) <= 100),
  author_avatar_path text,
  author_role text not null default 'Student' check (author_role in ('Student', 'Staff')),
  content text not null default '' check (char_length(content) <= 5000),
  audience text not null default 'everyone' check (audience in ('everyone', 'friends')),
  media_path text,
  media_type text,
  likes_count integer not null default 0 check (likes_count >= 0),
  comments_count integer not null default 0 check (comments_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (content <> '' or media_path is not null),
  check ((media_path is null) = (media_type is null)),
  check (media_path is null or media_path like (author_id::text || '/%')),
  check (author_avatar_path is null or author_avatar_path = (author_id::text || '/avatar'))
);

create index campus_posts_feed_idx
  on public.campus_posts (created_at desc);
create index campus_posts_author_feed_idx
  on public.campus_posts (author_id, created_at desc);
create index campus_posts_audience_feed_idx
  on public.campus_posts (audience, created_at desc);

create table public.campus_post_likes (
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index campus_post_likes_user_idx
  on public.campus_post_likes (user_id, created_at desc);

create function public.refresh_campus_post_likes_count()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  affected_post_id uuid;
begin
  if tg_op = 'DELETE' then
    affected_post_id := old.post_id;
  else
    affected_post_id := new.post_id;
  end if;

  update public.campus_posts
  set likes_count = (
    select count(*)::integer
    from public.campus_post_likes
    where post_id = affected_post_id
  )
  where id = affected_post_id;
  return null;
end;
$$;

create trigger campus_post_likes_refresh_count
after insert or delete on public.campus_post_likes
for each row execute function public.refresh_campus_post_likes_count();

create table public.campus_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null default '' check (char_length(author_name) <= 100),
  author_avatar_path text,
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (author_avatar_path is null or author_avatar_path = (author_id::text || '/avatar'))
);

create index campus_post_comments_feed_idx
  on public.campus_post_comments (post_id, created_at asc);

create function public.refresh_campus_post_comments_count()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  affected_post_id uuid;
begin
  if tg_op = 'DELETE' then
    affected_post_id := old.post_id;
  else
    affected_post_id := new.post_id;
  end if;

  update public.campus_posts
  set comments_count = (
    select count(*)::integer
    from public.campus_post_comments
    where post_id = affected_post_id
  )
  where id = affected_post_id;
  return null;
end;
$$;

create trigger campus_post_comments_refresh_count
after insert or delete on public.campus_post_comments
for each row execute function public.refresh_campus_post_comments_count();

create table public.campus_saved_posts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index campus_saved_posts_user_idx
  on public.campus_saved_posts (user_id, created_at desc);

create table public.campus_hidden_posts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

alter table public.campus_posts enable row level security;
alter table public.campus_post_likes enable row level security;
alter table public.campus_post_comments enable row level security;
alter table public.campus_saved_posts enable row level security;
alter table public.campus_hidden_posts enable row level security;

revoke all on public.campus_posts from public, anon, authenticated;
revoke all on public.campus_post_likes from public, anon, authenticated;
revoke all on public.campus_post_comments from public, anon, authenticated;
revoke all on public.campus_saved_posts from public, anon, authenticated;
revoke all on public.campus_hidden_posts from public, anon, authenticated;

grant all on public.campus_posts to service_role;
grant all on public.campus_post_likes to service_role;
grant all on public.campus_post_comments to service_role;
grant all on public.campus_saved_posts to service_role;
grant all on public.campus_hidden_posts to service_role;

update storage.buckets
set public = false
where id = 'post-images';

drop policy if exists "public can view post images" on storage.objects;