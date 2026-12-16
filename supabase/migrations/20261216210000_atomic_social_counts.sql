set transaction isolation level serializable;

create or replace function public.refresh_campus_post_likes_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.campus_posts
    set likes_count = likes_count - 1
    where id = old.post_id;
  else
    update public.campus_posts
    set likes_count = likes_count + 1
    where id = new.post_id;
  end if;
  return null;
end;
$$;

create or replace function public.refresh_campus_post_comments_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.campus_posts
    set comments_count = comments_count - 1
    where id = old.post_id;
  else
    update public.campus_posts
    set comments_count = comments_count + 1
    where id = new.post_id;
  end if;
  return null;
end;
$$;

create or replace function public.refresh_campus_post_comment_likes_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.campus_post_comments
    set likes_count = likes_count - 1
    where id = old.comment_id;
  else
    update public.campus_post_comments
    set likes_count = likes_count + 1
    where id = new.comment_id;
  end if;
  return null;
end;
$$;

update public.campus_posts as post
set likes_count = (
      select count(*)::integer
      from public.campus_post_likes as likes
      where likes.post_id = post.id
    ),
    comments_count = (
      select count(*)::integer
      from public.campus_post_comments as comments
      where comments.post_id = post.id
    );

update public.campus_post_comments as comment
set likes_count = (
  select count(*)::integer
  from public.campus_post_comment_likes as likes
  where likes.comment_id = comment.id
);
