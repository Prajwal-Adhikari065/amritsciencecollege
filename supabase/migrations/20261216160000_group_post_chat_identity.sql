alter table public.campus_group_post_comments
  add column if not exists is_anonymous boolean not null default true,
  add column if not exists anonymous_number integer;

alter table public.campus_group_post_comments
  drop constraint if exists campus_group_post_comments_identity_check;

with first_anonymous_messages as (
  select distinct on (post_id, created_by)
    post_id,
    created_by,
    created_at,
    id
  from public.campus_group_post_comments
  where is_anonymous
  order by post_id, created_by, created_at, id
),
numbered_participants as (
  select
    post_id,
    created_by,
    row_number() over (partition by post_id order by created_at, id)::integer as anonymous_number
  from first_anonymous_messages
)
update public.campus_group_post_comments as message
set anonymous_number = participant.anonymous_number
from numbered_participants as participant
where message.post_id = participant.post_id
  and message.created_by is not distinct from participant.created_by
  and message.is_anonymous;

alter table public.campus_group_post_comments
  add constraint campus_group_post_comments_identity_check
    check (
      (is_anonymous and anonymous_number is not null and anonymous_number > 0)
      or (not is_anonymous and anonymous_number is null)
    );

drop index if exists public.campus_group_post_comments_anonymous_number_idx;

create or replace function public.assign_campus_group_chat_anonymous_number()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  participant_number integer;
begin
  if new.is_anonymous then
    perform 1
    from public.campus_group_posts
    where id = new.post_id
    for update;

    select message.anonymous_number
    into participant_number
    from public.campus_group_post_comments as message
    where message.post_id = new.post_id
      and message.is_anonymous
      and message.created_by is not distinct from new.created_by
      and message.anonymous_number is not null
    order by message.created_at, message.id
    limit 1;

    if participant_number is null then
      select coalesce(max(message.anonymous_number), 0) + 1
      into participant_number
      from public.campus_group_post_comments as message
      where message.post_id = new.post_id;
    end if;

    new.anonymous_number := participant_number;
  else
    new.anonymous_number := null;
  end if;

  return new;
end;
$$;

drop trigger if exists campus_group_chat_assign_anonymous_number on public.campus_group_post_comments;
create trigger campus_group_chat_assign_anonymous_number
  before insert on public.campus_group_post_comments
  for each row execute function public.assign_campus_group_chat_anonymous_number();

create or replace function public.broadcast_campus_group_post_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  author_label text;
begin
  if new.is_anonymous then
    author_label := 'Participant ' || new.anonymous_number::text;
  else
    select coalesce(nullif(btrim(profile.display_name), ''), 'Community member')
    into author_label
    from public.profiles as profile
    where profile.id = new.created_by;
    author_label := coalesce(author_label, 'Community member');
  end if;

  perform realtime.send(
    payload => jsonb_build_object(
      'id', new.id,
      'postId', new.post_id,
      'content', coalesce(new.content, ''),
      'createdAt', new.created_at,
      'hasImage', new.image_path is not null,
      'authorLabel', author_label
    ),
    event => 'new-message',
    topic => 'group-post-chat:' || new.post_id::text,
    private => true
  );
  return new;
end;
$$;
