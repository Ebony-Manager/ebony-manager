-- El color vive en el ítem de Diseño (nombre, código y tipo). Se elige de los colores ya usados (los de otros
-- ítems y las muestras de pintura) o se crea uno nuevo con el código en su formato. La orden de producción toma
-- el color del ítem; el historial de colores sale de aquí.

alter table public.project_items add column if not exists color_name text;
alter table public.project_items add column if not exists color_code text;
alter table public.project_items add column if not exists color_family text;
alter table public.project_items drop constraint if exists project_items_color_family;
alter table public.project_items add constraint project_items_color_family check (
  color_family is null or color_family in ('base_6501', 'metalizado_7666', 'sherwin_williams', 'benjamin_moore', 'ncs', 'texturizado', 'chapilla', 'otro')
);

-- Los colores ya conocidos, para escoger: los de los ítems (con cuántos proyectos los usan) y las muestras de
-- pintura del Taller. Uno por nombre + código.
create or replace function public.known_colors()
returns table (name text, code text, family text, projects integer, from_samples boolean)
language sql stable security definer set search_path = ''
as $$
  with c as (
    select btrim(i.color_name) as name, nullif(btrim(i.color_code), '') as code, i.color_family as family, i.project_id, false as sample
      from public.project_items i
     where nullif(btrim(i.color_name), '') is not null
    union all
    select btrim(s.name), nullif(btrim(s.official_code), ''),
           case s.kind when 'sherwin_williams' then 'sherwin_williams' when 'benjamin_moore' then 'benjamin_moore'
                       when 'chapilla' then 'chapilla' else 'otro' end,
           w.project_id, true
      from public.paint_samples s
      join public.work_orders w on w.id = s.work_order_id
     where nullif(btrim(s.name), '') is not null
  )
  select min(name), code, (array_agg(family order by sample))[1], count(distinct project_id)::integer, bool_or(sample)
    from c
   where private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('taller')
   group by lower(name), code
   order by count(distinct project_id) desc, min(name)
$$;
revoke all on function public.known_colors() from public, anon;
grant execute on function public.known_colors() to authenticated;

-- Cambiar el color del ítem lo pasa a sus órdenes de producción que todavía se arman o revisan.
create or replace function private.item_color_to_orders()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.color_name, new.color_code) is distinct from (old.color_name, old.color_code) then
    update public.production_order_items oi
       set color = nullif(concat_ws(' · ', nullif(btrim(new.color_name), ''), nullif(btrim(new.color_code), '')), '')
      from public.production_orders o
     where oi.item_id = new.id and o.id = oi.order_id and o.status in ('borrador', 'en_revision', 'por_corregir');
  end if;
  return null;
end;
$$;
drop trigger if exists project_items_color_to_orders on public.project_items;
create trigger project_items_color_to_orders after update of color_name, color_code on public.project_items
  for each row execute function private.item_color_to_orders();
