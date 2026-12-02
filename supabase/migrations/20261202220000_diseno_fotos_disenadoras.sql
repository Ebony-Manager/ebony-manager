-- La foto de cada diseñadora (para su avatar en el tablero y la ficha del ítem), sin abrir Personal.
create or replace function public.project_designer_photos()
returns table (employee_id uuid, photo_path text)
language sql stable security definer set search_path = ''
as $$
  select distinct e.id, e.photo_path
    from public.project_designers d
    join public.payroll_employees e on e.id = d.employee_id
   where e.photo_path is not null
     and (private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('diseno'))
$$;
revoke all on function public.project_designer_photos() from public, anon;
grant execute on function public.project_designer_photos() to authenticated;
