create table public.campus_explore_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index campus_explore_items_feed_idx
  on public.campus_explore_items (created_at desc, id desc);

alter table public.campus_explore_items enable row level security;

revoke all on public.campus_explore_items from public, anon, authenticated;
grant all on public.campus_explore_items to service_role;
