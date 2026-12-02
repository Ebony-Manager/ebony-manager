-- Proveedores de la orden: los habituales a un toque. Para escoger se devuelven también los rubros del Directorio
-- (madera y láminas → corte y canteo, herrajes, vidrios) y cuántas veces se usó cada uno por tipo en órdenes anteriores.
create or replace function public.production_supplier_picks()
returns table (id uuid, name text, rubros text[], uses jsonb)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.name, s.rubros,
         coalesce((select jsonb_object_agg(u.supplies, u.n)
                     from (select ps.supplies, count(*) as n from public.production_order_suppliers ps
                            where ps.supplier_id = s.id group by ps.supplies) u), '{}'::jsonb)
    from public.suppliers s
   where s.active and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))
   order by s.name
$$;
revoke all on function public.production_supplier_picks() from public, anon;
grant execute on function public.production_supplier_picks() to authenticated;
