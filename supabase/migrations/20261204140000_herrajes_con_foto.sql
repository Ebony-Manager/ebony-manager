-- Orden de producción → herraje del inventario: la lista trae la foto de cada
-- artículo para escoger sin confundir (brazo mecánico vs. hidráulico; Carlos, 4 dic).
drop function if exists public.hardware_variant_options();
create function public.hardware_variant_options()
returns table(variant_id uuid, item_id uuid, name text, variant text, unit text, category text, stock numeric, photo_path text)
language sql stable security definer set search_path = '' as $$
  select v.id, i.id, i.name, nullif(btrim(v.label), ''), i.unit, c.name, v.stock_qty, i.photo_path
    from public.inventory_variants v
    join public.inventory_items i on i.id = v.item_id
    left join public.inventory_categories c on c.id = i.category_id
   where v.active and i.active
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('almacen'))
   order by (c.name = 'Herrajería') desc nulls last, c.name, i.name, v.sort_order
$$;
revoke all on function public.hardware_variant_options() from public, anon;
grant execute on function public.hardware_variant_options() to authenticated;
