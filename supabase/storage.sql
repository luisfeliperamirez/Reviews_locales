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

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'restaurant_images_anon_select'
  ) then
    create policy restaurant_images_anon_select
      on storage.objects for select to anon
      using (bucket_id = 'restaurant-images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'restaurant_images_anon_insert'
  ) then
    create policy restaurant_images_anon_insert
      on storage.objects for insert to anon
      with check (bucket_id = 'restaurant-images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'restaurant_images_anon_delete'
  ) then
    create policy restaurant_images_anon_delete
      on storage.objects for delete to anon
      using (bucket_id = 'restaurant-images');
  end if;
end
$$;
