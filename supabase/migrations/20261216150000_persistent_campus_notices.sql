create table public.campus_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null
    check (char_length(btrim(title)) between 1 and 200),
  content text not null
    check (char_length(btrim(content)) between 1 and 10000),
  institution_name text not null default 'Amrit Science Campus'
    check (char_length(btrim(institution_name)) between 1 and 150),
  institution_address text not null default ''
    check (char_length(institution_address) <= 250),
  issue_date date,
  signatory_name text not null default ''
    check (char_length(signatory_name) <= 120),
  designation text not null default ''
    check (char_length(designation) <= 120),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index campus_notices_created_at_idx
  on public.campus_notices (created_at desc, id desc);

alter table public.campus_notices enable row level security;

revoke all on public.campus_notices from public, anon, authenticated;
grant all on public.campus_notices to service_role;
