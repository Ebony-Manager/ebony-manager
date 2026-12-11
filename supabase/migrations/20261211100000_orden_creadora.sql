-- La tarjeta de la orden de producción muestra a quien la creó (su nombre en Personal), no a todas las diseñadoras
-- del proyecto (Carlos, 11 dic: OP-004 salía con 3). Las diseñadoras no leen perfiles ajenos: va por esta función.
create or replace function public.production_order_creators()
returns table (order_id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select o.id, coalesce(e.name, nullif(btrim(p.full_name), ''), p.email)
    from public.production_orders o
    join public.profiles p on p.id = o.created_by
    left join public.allowed_emails a on lower(a.email) = lower(p.email)
    left join public.payroll_employees e on e.id = a.employee_id
   where private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')
$$;
revoke all on function public.production_order_creators() from public, anon;
grant execute on function public.production_order_creators() to authenticated;
