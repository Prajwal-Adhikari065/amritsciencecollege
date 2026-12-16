alter table public.campus_posts
  add column if not exists media_url text,
  add column if not exists media_provider text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'campus_posts_public_media_url_audience_check'
      and conrelid = 'public.campus_posts'::regclass
  ) then
    alter table public.campus_posts
      add constraint campus_posts_public_media_url_audience_check
      check (media_url is null or (audience = 'everyone' and media_path is not null));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'campus_posts_media_provider_check'
      and conrelid = 'public.campus_posts'::regclass
  ) then
    alter table public.campus_posts
      add constraint campus_posts_media_provider_check
      check (
        media_provider is null
        or media_provider in ('supabase', 'r2')
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'campus_posts_r2_media_check'
      and conrelid = 'public.campus_posts'::regclass
  ) then
    alter table public.campus_posts
      add constraint campus_posts_r2_media_check
      check (
        media_provider is distinct from 'r2'
        or (
          audience = 'everyone'
          and media_path is not null
          and media_url is not null
        )
      );
  end if;
end;
$$;

update storage.buckets
set public = false
where id = 'public-post-images'
  and not exists (
    select 1
    from public.campus_posts
    where media_url is not null
      and media_provider is distinct from 'r2'
  );
