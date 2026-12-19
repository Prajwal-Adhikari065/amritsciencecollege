alter table public.user_roles
  drop constraint if exists user_roles_role_check;

alter table public.user_roles
  add constraint user_roles_role_check
  check (role in ('student', 'staff', 'admin', 'verification_reviewer', 'super_admin'));

create table if not exists public.role_change_audit (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users (id) on delete restrict,
  target_user_id uuid not null references auth.users (id) on delete restrict,
  action text not null check (action in ('bootstrap', 'grant', 'revoke')),
  role text not null
    check (role in ('student', 'staff', 'admin', 'verification_reviewer', 'super_admin')),
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists role_change_audit_target_created_idx
  on public.role_change_audit (target_user_id, created_at desc);

alter table public.role_change_audit enable row level security;

revoke all on public.role_change_audit from public, anon, authenticated;
grant select, insert on public.role_change_audit to service_role;
grant usage, select on sequence public.role_change_audit_id_seq to service_role;

create table if not exists public.super_admin_audit (
  id bigint generated always as identity primary key,
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  target_user_id uuid references auth.users (id) on delete restrict,
  action text not null
    check (action in (
      'account_suspended',
      'account_unsuspended',
      'password_reset_sent',
      'role_granted',
      'role_revoked',
      'id_card_viewed'
    )),
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists super_admin_audit_created_idx
  on public.super_admin_audit (created_at desc);

alter table public.super_admin_audit enable row level security;
revoke all on public.super_admin_audit from public, anon, authenticated;
grant select, insert on public.super_admin_audit to service_role;
grant usage, select on sequence public.super_admin_audit_id_seq to service_role;

alter table public.super_admin_audit
  drop constraint if exists super_admin_audit_action_check;

alter table public.super_admin_audit
  add constraint super_admin_audit_action_check
  check (action in (
    'account_suspended',
    'account_unsuspended',
    'password_reset_sent',
    'role_granted',
    'role_revoked',
    'id_card_viewed'
  ));

alter table public.sensitive_document_access_logs
  drop constraint if exists sensitive_document_access_logs_action_check;

alter table public.sensitive_document_access_logs
  add constraint sensitive_document_access_logs_action_check
  check (action in ('preview_requested', 'admin_preview_requested', 'verified', 'rejected'));

create or replace function public.bootstrap_super_admin(p_user_id uuid, p_reason text default 'Initial owner bootstrap')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null then
    raise exception 'A valid user is required';
  end if;
  if exists (
    select 1
    from public.user_roles
    where role = 'super_admin'
  ) then
    raise exception 'A super admin already exists';
  end if;
  if not exists (
    select 1
    from auth.users
    where id = p_user_id
  ) then
    raise exception 'Target user does not exist';
  end if;

  insert into public.user_roles (user_id, role)
  values (p_user_id, 'super_admin')
  on conflict (user_id, role) do nothing;

  insert into public.role_change_audit (
    actor_user_id,
    target_user_id,
    action,
    role,
    reason
  )
  values (p_user_id, p_user_id, 'bootstrap', 'super_admin', p_reason);
end;
$$;

create or replace function public.grant_app_role(
  p_user_id uuid,
  p_role text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  if not exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'super_admin'
  ) then
    raise exception 'Super admin role required';
  end if;
  if p_user_id is null or p_role is null
    or p_role not in ('student', 'staff', 'admin', 'verification_reviewer', 'super_admin') then
    raise exception 'A valid target user and role are required';
  end if;
  if p_reason is not null and char_length(p_reason) > 500 then
    raise exception 'The role-change reason is too long';
  end if;
  if not exists (
    select 1
    from auth.users
    where id = p_user_id
  ) then
    raise exception 'Target user does not exist';
  end if;

  insert into public.user_roles (user_id, role)
  values (p_user_id, p_role)
  on conflict (user_id, role) do nothing;

  insert into public.role_change_audit (
    actor_user_id,
    target_user_id,
    action,
    role,
    reason
  )
  values (auth.uid(), p_user_id, 'grant', p_role, p_reason);
end;
$$;

create or replace function public.revoke_app_role(
  p_user_id uuid,
  p_role text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  super_admin_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  if not exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'super_admin'
  ) then
    raise exception 'Super admin role required';
  end if;
  if p_user_id is null or p_role is null
    or p_role not in ('student', 'staff', 'admin', 'verification_reviewer', 'super_admin') then
    raise exception 'A valid target user and role are required';
  end if;
  if p_reason is not null and char_length(p_reason) > 500 then
    raise exception 'The role-change reason is too long';
  end if;
  if p_role = 'super_admin' and p_user_id = auth.uid() then
    raise exception 'A super admin cannot revoke their own super admin role';
  end if;
  if p_role = 'super_admin' then
    select count(*)
    into super_admin_count
    from public.user_roles
    where role = 'super_admin';

    if super_admin_count <= 1
      and exists (
        select 1
        from public.user_roles
        where user_id = p_user_id
          and role = 'super_admin'
      ) then
      raise exception 'The final super admin cannot be revoked';
    end if;
  end if;

  delete from public.user_roles
  where user_id = p_user_id
    and role = p_role;

  insert into public.role_change_audit (
    actor_user_id,
    target_user_id,
    action,
    role,
    reason
  )
  values (auth.uid(), p_user_id, 'revoke', p_role, p_reason);
end;
$$;

revoke all on function public.bootstrap_super_admin(uuid, text) from public, anon, authenticated;
grant execute on function public.bootstrap_super_admin(uuid, text) to service_role;
revoke all on function public.grant_app_role(uuid, text, text) from public, anon;
grant execute on function public.grant_app_role(uuid, text, text) to authenticated;
revoke all on function public.revoke_app_role(uuid, text, text) from public, anon;
grant execute on function public.revoke_app_role(uuid, text, text) to authenticated;

create or replace function public.review_student_verification(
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
      and role in ('verification_reviewer', 'admin', 'super_admin')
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

revoke all on function public.review_student_verification(uuid, text) from public, anon;
grant execute on function public.review_student_verification(uuid, text) to authenticated;
