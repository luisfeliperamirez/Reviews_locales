insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'restaurant-images',
  'restaurant-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists restaurant_images_anon_select on storage.objects;
create policy restaurant_images_anon_select
  on storage.objects for select to anon
  using (bucket_id = 'restaurant-images');

drop policy if exists restaurant_images_anon_insert on storage.objects;
create policy restaurant_images_anon_insert
  on storage.objects for insert to anon
  with check (bucket_id = 'restaurant-images');

drop policy if exists restaurant_images_anon_delete on storage.objects;

drop policy if exists restaurant_images_admin_select on storage.objects;
create policy restaurant_images_admin_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'restaurant-images'
    and (select public.is_admin())
  );

drop policy if exists restaurant_images_admin_insert on storage.objects;
create policy restaurant_images_admin_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'restaurant-images'
    and (select public.is_admin())
  );

drop policy if exists restaurant_images_admin_delete on storage.objects;
create policy restaurant_images_admin_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'restaurant-images'
    and (select public.is_admin())
  );
