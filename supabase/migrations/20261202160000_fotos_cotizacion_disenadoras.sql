-- Las fotos de los ítems de la cotización para la diseñadora: al hacer una versión nueva (V2) las fotos se quedan en la
-- carpeta de la versión anterior, así que la regla por carpeta las bloqueaba. Ahora se ve toda foto que use un ítem de
-- una cotización aprobada de un proyecto suyo, esté en la carpeta que esté.
create or replace function private.designer_can_see_quote_image(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
      from public.quote_section_images i
      join public.quote_sections s on s.id = i.section_id
      join public.quotes q on q.id = s.quote_id
     where i.path = p_path and q.status = 'APROBADA' and q.project_id is not null and private.is_designer_of(q.project_id)
  )
$$;
revoke all on function private.designer_can_see_quote_image(text) from public, anon;
grant execute on function private.designer_can_see_quote_image(text) to authenticated;

drop policy if exists "quote_images_designer_read" on storage.objects;
create policy "quote_images_designer_read" on storage.objects for select to authenticated
  using (bucket_id = 'quote-images' and private.designer_can_see_quote_image(name));
