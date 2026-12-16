update storage.buckets
set public = false
where id = 'post-images';

drop policy if exists "public can view post images" on storage.objects;
