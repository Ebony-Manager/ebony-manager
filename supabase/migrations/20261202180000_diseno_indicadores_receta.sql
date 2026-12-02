-- Indicadores del ítem en Diseño (luz LED, vidrio/espejo, metal, tapicería): las categorías de las líneas de la receta
-- de su cotización. Solo las categorías (sin precios ni cantidades), para quien ve el ítem.
create or replace function public.project_item_recipe_categories(p_ids uuid[])
returns table (item_id uuid, categories text[])
language sql stable security definer set search_path = ''
as $$
  select i.id, array_agg(distinct l.category) filter (where l.category is not null)
    from public.project_items i
    join public.quote_lines l on l.section_id = i.quote_section_id
   where i.id = any (p_ids)
     and (private.has_module('proyectos') or private.has_module('contratistas') or private.is_designer_of(i.project_id))
   group by i.id
$$;
revoke all on function public.project_item_recipe_categories(uuid[]) from public, anon;
grant execute on function public.project_item_recipe_categories(uuid[]) to authenticated;
