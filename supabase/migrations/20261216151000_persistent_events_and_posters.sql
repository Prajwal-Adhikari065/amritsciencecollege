create table public.campus_events (
  id uuid primary key default gen_random_uuid(),
  title text not null default '' check (char_length(title) <= 200),
  description text not null default '' check (char_length(description) <= 10000),
  category text not null default '' check (char_length(category) <= 100),
  starts_at timestamptz,
  image_path text,
  image_url text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (title <> '' or image_path is not null),
  check ((image_path is null) = (image_url is null))
);

create index campus_events_created_at_idx
  on public.campus_events (created_at desc, id desc);

alter table public.campus_events enable row level security;

revoke all on public.campus_events from public, anon, authenticated;
grant all on public.campus_events to service_role;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'event-posters',
  'event-posters',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public can view event posters" on storage.objects;
create policy "public can view event posters"
  on storage.objects for select to public
  using (bucket_id = 'event-posters');
