-- Taller muestra la foto de los pintores (contratistas): quien tiene Taller la puede ver (solo leer).
-- Antes solo la veía quien tenía Contratistas, Documentos o Almacén, y al pintor no le salía su propia foto.
drop policy if exists "contractor_photos_taller_read" on storage.objects;
create policy "contractor_photos_taller_read" on storage.objects for select to authenticated
  using (bucket_id = 'contractor-photos' and private.has_module('taller'));
