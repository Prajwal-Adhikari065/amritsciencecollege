alter table public.campus_group_posts
  add column show_author boolean not null default false;

alter table public.campus_group_posts
  add constraint campus_group_posts_visibility_consistent
  check (not show_author or not is_anonymous);
