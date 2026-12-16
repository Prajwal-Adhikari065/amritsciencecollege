create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (requester_id <> recipient_id)
);

create unique index friendships_active_pair_unique
  on public.friendships (
    least(requester_id, recipient_id),
    greatest(requester_id, recipient_id)
  )
  where status in ('pending', 'accepted');

create index friendships_requester_status_idx
  on public.friendships (requester_id, status, created_at desc);
create index friendships_recipient_status_idx
  on public.friendships (recipient_id, status, created_at desc);

alter table public.friendships enable row level security;
revoke all on public.friendships from public, anon, authenticated;
grant select, insert, update, delete on public.friendships to authenticated;

create policy "users read their own friendships"
  on public.friendships for select to authenticated
  using (requester_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create policy "users send friend requests"
  on public.friendships for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and status = 'pending'
  );

create policy "recipients respond to pending friend requests"
  on public.friendships for update to authenticated
  using (
    recipient_id = (select auth.uid())
    and status = 'pending'
  )
  with check (
    recipient_id = (select auth.uid())
    and status in ('accepted', 'declined')
  );

create function public.guard_friendship_response()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id
    or new.requester_id <> old.requester_id
    or new.recipient_id <> old.recipient_id
    or old.status <> 'pending'
    or new.status not in ('accepted', 'declined')
  then
    raise exception 'Friend request identity and response state cannot be changed';
  end if;
  return new;
end;
$$;

create trigger friendships_guard_response
before update on public.friendships
for each row execute function public.guard_friendship_response();

create policy "users remove their own friendships"
  on public.friendships for delete to authenticated
  using (requester_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create table public.post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null,
  post_author_id uuid not null references public.profiles (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null
    check (reason in ('spam', 'harassment', 'hate', 'violence', 'inappropriate', 'other')),
  details text not null default ''
    check (char_length(details) <= 1000),
  post_text text not null default ''
    check (char_length(post_text) <= 5000),
  media_path text,
  audience text not null check (audience in ('everyone', 'friends')),
  status text not null default 'open'
    check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  unique (post_id, reporter_id)
);

create index post_reports_status_created_idx
  on public.post_reports (status, created_at desc);

alter table public.post_reports enable row level security;
revoke all on public.post_reports from public, anon, authenticated;
grant select, insert, update on public.post_reports to service_role;
