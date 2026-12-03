-- Diseño también puede crear la carpeta de Drive del proyecto (al subir la hoja
-- de medidas o escoger de Drive en un proyecto que aún no tenía carpeta).
-- Misma lista que VIEWERS en src/app/(app)/drive-actions.ts.
create or replace function public.set_project_drive_folder(p_id uuid, p_folder_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_folder text;
begin
  if not (private.has_module('proyectos') or private.has_module('contratistas')
          or private.has_module('cotizacion') or private.has_module('diseno')) then
    raise exception 'SIN_PERMISO';
  end if;
  update public.projects set drive_folder_id = coalesce(drive_folder_id, p_folder_id)
   where id = p_id
   returning drive_folder_id into v_folder;
  return v_folder;
end;
$$;

revoke all on function public.set_project_drive_folder(uuid, text) from public, anon;
grant execute on function public.set_project_drive_folder(uuid, text) to authenticated;
