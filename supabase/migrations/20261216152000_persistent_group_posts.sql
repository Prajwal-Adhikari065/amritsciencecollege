create table public.campus_group_posts (
  id uuid primary key default gen_random_uuid(),
  group_slug text not null check (char_length(group_slug) <= 80),
  post_type text not null check (char_length(post_type) <= 80),
  title text not null default '' check (char_length(title) <= 200),
  content text not null check (char_length(content) between 1 and 5000),
  fields jsonb not null default '{}'::jsonb check (jsonb_typeof(fields) = 'object'),
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array'),
  is_anonymous boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index campus_group_posts_feed_idx
  on public.campus_group_posts (group_slug, created_at desc, id desc);

alter table public.campus_group_posts enable row level security;

revoke all on public.campus_group_posts from public, anon, authenticated;
grant all on public.campus_group_posts to service_role;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'community-post-media',
  'community-post-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public can view community post media" on storage.objects;
create policy "public can view community post media"
  on storage.objects for select to public
  using (bucket_id = 'community-post-media');
