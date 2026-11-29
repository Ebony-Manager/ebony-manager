-- El historial de un trabajo de Taller decía «alguien» cuando lo movía un contratista (el pintor): los nombres
-- salían solo de Personal. Esto da el nombre de cualquier usuario de la app, solo para quien tiene Taller.
create or replace function public.taller_user_names(p_ids uuid[])
returns table (user_id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name from public.profiles p
   where p.id = any(p_ids) and private.has_module('taller')
$$;
revoke all on function public.taller_user_names(uuid[]) from public, anon;
grant execute on function public.taller_user_names(uuid[]) to authenticated;
