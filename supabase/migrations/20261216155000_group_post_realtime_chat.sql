alter table public.campus_group_post_comments
  alter column content drop not null,
  add column image_path text,
  add column image_mime_type text;

alter table public.campus_group_post_comments
  drop constraint if exists campus_group_post_comments_content_check,
  add constraint campus_group_post_comments_content_check
    check (
      (content is not null and char_length(content) between 1 and 2000)
      or (content is null and image_path is not null)
    ),
  add constraint campus_group_post_comments_image_pair_check
    check ((image_path is null) = (image_mime_type is null));

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'group-chat-images',
  'group-chat-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "authenticated can receive group post chat" on realtime.messages;
create policy "authenticated can receive group post chat"
  on realtime.messages for select to authenticated
  using (
    realtime.topic() ~ '^group-post-chat:[0-9a-fA-F-]{36}$'
    and extension in ('broadcast', 'presence')
  );

drop policy if exists "authenticated can track group post chat presence" on realtime.messages;
create policy "authenticated can track group post chat presence"
  on realtime.messages for insert to authenticated
  with check (
    extension = 'presence'
    and realtime.topic() ~ '^group-post-chat:[0-9a-fA-F-]{36}$'
  );

create or replace function public.broadcast_campus_group_post_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    payload => jsonb_build_object(
      'id', new.id,
      'postId', new.post_id,
      'content', coalesce(new.content, ''),
      'createdAt', new.created_at,
      'hasImage', new.image_path is not null
    ),
    event => 'new-message',
    topic => 'group-post-chat:' || new.post_id::text,
    private => true
  );
  return new;
end;
$$;

drop trigger if exists campus_group_post_chat_broadcast on public.campus_group_post_comments;
create trigger campus_group_post_chat_broadcast
  after insert on public.campus_group_post_comments
  for each row execute function public.broadcast_campus_group_post_chat_message();
