-- ===========================================================================
-- LoanManager Pro - 0005 Almacenamiento del logo
-- Bucket público "branding" para el logo del negocio.
-- Solo el administrador puede subir, reemplazar o borrar archivos.
-- ===========================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'branding',
  'branding',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "branding_public_read" on storage.objects
  for select to public
  using (bucket_id = 'branding');

create policy "branding_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'branding' and public.is_admin());

create policy "branding_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'branding' and public.is_admin())
  with check (bucket_id = 'branding' and public.is_admin());

create policy "branding_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'branding' and public.is_admin());
