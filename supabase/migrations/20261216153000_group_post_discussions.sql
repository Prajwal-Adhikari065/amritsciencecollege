create table public.campus_group_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.campus_group_posts (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index campus_group_post_comments_feed_idx
  on public.campus_group_post_comments (post_id, created_at asc, id asc);

alter table public.campus_group_post_comments enable row level security;

revoke all on public.campus_group_post_comments from public, anon, authenticated;
grant all on public.campus_group_post_comments to service_role;
