alter table public.campus_posts
  add column description text not null default ''
    check (char_length(description) <= 5000);

alter table public.campus_posts
  drop constraint if exists campus_posts_check,
  add constraint campus_posts_content_or_description_check
    check (content <> '' or description <> '' or media_path is not null);
