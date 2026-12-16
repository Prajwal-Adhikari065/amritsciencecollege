create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 100),
  program text check (program is null or char_length(program) <= 150),
  college text check (college is null or char_length(college) <= 150),
  student_verification_status text not null default 'not_submitted'
    check (student_verification_status in ('not_submitted', 'pending', 'verified', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('student', 'staff', 'admin', 'verification_reviewer')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.student_verification_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  object_path text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'verified', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references auth.users (id) on delete restrict,
  reviewed_at timestamptz,
  check (object_path like (user_id::text || '/%')),
  check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  )
);

create unique index student_verification_one_pending_per_user
  on public.student_verification_submissions (user_id)
  where status = 'pending';

create index student_verification_user_submitted_idx
  on public.student_verification_submissions (user_id, submitted_at desc);

create table public.sensitive_document_access_logs (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.student_verification_submissions (id) on delete restrict,
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  action text not null check (action in ('preview_requested', 'verified', 'rejected')),
  created_at timestamptz not null default now()
);

create index sensitive_document_access_logs_submission_idx
  on public.sensitive_document_access_logs (submission_id, created_at desc);

create function public.update_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_update_updated_at
before update on public.profiles
for each row execute function public.update_updated_at();

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 100)
  );
  insert into public.user_roles (user_id, role)
  values (new.id, 'student');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create function public.mark_student_verification_pending()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status text;
begin
  select student_verification_status
  into current_status
  from public.profiles
  where id = new.user_id;

  if current_status is null or current_status = 'verified' then
    raise exception 'This account cannot submit another student ID';
  end if;

  update public.profiles
  set student_verification_status = 'pending'
  where id = new.user_id;
  return new;
end;
$$;

create trigger student_verification_submission_pending
before insert on public.student_verification_submissions
for each row execute function public.mark_student_verification_pending();

create function public.submit_student_verification(p_object_path text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  submission_id uuid;
begin
  if auth.uid() is null or p_object_path not like (auth.uid()::text || '/%') then
    raise exception 'A valid account-owned student ID image is required';
  end if;

  if not exists (
    select 1
    from storage.objects
    where bucket_id = 'student-id-cards'
      and name = p_object_path
      and metadata ->> 'mimetype' in ('image/jpeg', 'image/png', 'image/webp')
      and coalesce((metadata ->> 'size')::bigint, 0) between 1 and 5242880
  ) then
    raise exception 'The uploaded object is not an allowed student ID image';
  end if;

  insert into public.student_verification_submissions (user_id, object_path)
  values (auth.uid(), p_object_path)
  returning id into submission_id;

  return submission_id;
end;
$$;

create function public.review_student_verification(
  p_submission_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  submission_user_id uuid;
begin
  if auth.uid() is null or p_decision is null or p_decision not in ('verified', 'rejected') then
    raise exception 'A valid reviewer and decision are required';
  end if;

  if not exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('verification_reviewer', 'admin')
  ) then
    raise exception 'Reviewer role required';
  end if;

  update public.student_verification_submissions
  set status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_submission_id
    and status = 'pending'
  returning user_id into submission_user_id;

  if submission_user_id is null then
    raise exception 'Pending verification submission not found';
  end if;

  update public.profiles
  set student_verification_status = p_decision
  where id = submission_user_id;

  insert into public.sensitive_document_access_logs (submission_id, actor_user_id, action)
  values (p_submission_id, auth.uid(), p_decision);
end;
$$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.student_verification_submissions enable row level security;
alter table public.sensitive_document_access_logs enable row level security;

create policy "users read own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "users update own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "users read own roles"
  on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "users read own verification status"
  on public.student_verification_submissions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "reviewers read verification submissions"
  on public.student_verification_submissions for select to authenticated
  using (
    exists (
      select 1
      from public.user_roles
      where user_id = (select auth.uid())
        and role in ('verification_reviewer', 'admin')
    )
  );

create policy "users submit own student ID"
  on public.student_verification_submissions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and object_path like ((select auth.uid())::text || '/%')
  );

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, program, college) on public.profiles to authenticated;
grant select on public.profiles to service_role;

revoke all on public.user_roles from anon, authenticated;
grant select on public.user_roles to authenticated;
grant select on public.user_roles to service_role;

revoke all on public.student_verification_submissions from anon, authenticated;
grant select (
  id,
  user_id,
  object_path,
  status,
  submitted_at,
  reviewed_at
) on public.student_verification_submissions to authenticated;
grant select on public.student_verification_submissions to service_role;

revoke all on public.sensitive_document_access_logs from public, anon, authenticated;
grant insert on public.sensitive_document_access_logs to service_role;
grant usage, select on sequence public.sensitive_document_access_logs_id_seq to service_role;

revoke all on function public.submit_student_verification(text) from public;
grant execute on function public.submit_student_verification(text) to authenticated;
revoke all on function public.review_student_verification(uuid, text) from public;
grant execute on function public.review_student_verification(uuid, text) to authenticated;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'student-id-cards',
  'student-id-cards',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "students upload ID to own folder" on storage.objects;
drop policy if exists "students clean up unsubmitted ID uploads" on storage.objects;
