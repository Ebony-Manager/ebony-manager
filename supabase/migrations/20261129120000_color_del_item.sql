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

-- La muestra de la que sale el color (lo primero que se escoge: las muestras del proyecto). Si la muestra todavía
-- está en el taller, el código llega solo cuando el pintor la marca lista.
alter table public.project_items add column if not exists color_sample_id uuid references public.paint_samples(id) on delete set null;
create index if not exists project_items_color_sample_idx on public.project_items (color_sample_id) where color_sample_id is not null;

-- El tipo y el código de una muestra en el formato de los colores (SW siempre «SW 7004»).
create or replace function private.sample_color_family(p_kind text)
returns text language sql immutable set search_path = ''
as $$ select case p_kind when 'sherwin_williams' then 'sherwin_williams' when 'benjamin_moore' then 'benjamin_moore'
                         when 'chapilla' then 'chapilla' else 'otro' end $$;
create or replace function private.sample_color_code(p_kind text, p_code text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when nullif(btrim(p_code), '') is null or p_kind = 'chapilla' then null
    when p_kind = 'sherwin_williams' and upper(regexp_replace(p_code, '[\s.\-]', '', 'g')) ~ '^(SW)?\d{4}$'
      then 'SW ' || right(regexp_replace(p_code, '\D', '', 'g'), 4)
    else upper(regexp_replace(btrim(p_code), '\s+', ' ', 'g'))
  end
$$;

-- Las muestras del proyecto, para escoger el color de un ítem: estado del trabajo, foto (la del resultado si ya
-- está; si no, la de referencia) y cuántos ítems ya la usan.
create or replace function public.project_color_samples(p_project uuid)
returns table (id uuid, name text, family text, code text, status text, photo_file_id text, requested_at timestamptz, items integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, btrim(s.name), private.sample_color_family(s.kind), private.sample_color_code(s.kind, s.official_code), w.status,
         (select f.drive_file_id from public.work_order_files f
           where f.sample_id = s.id order by (f.role = 'resultado') desc, f.created_at desc limit 1),
         w.created_at,
         (select count(*)::integer from public.project_items i where i.color_sample_id = s.id)
    from public.paint_samples s
    join public.work_orders w on w.id = s.work_order_id
   where w.project_id = p_project and w.status <> 'cancelado'
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('taller'))
   order by (w.status = 'listo') desc, w.created_at desc, s.sort_order
$$;
revoke all on function public.project_color_samples(uuid) from public, anon;
grant execute on function public.project_color_samples(uuid) to authenticated;

-- Escoger una muestra (lista) para un ítem es aprobarla: toma su nombre, tipo y código, y queda ligada.
create or replace function public.set_item_color_sample(p_item uuid, p_sample uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s record;
begin
  if not (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')) then
    raise exception 'Sin permiso';
  end if;
  select ps.name, ps.kind, ps.official_code into s
    from public.paint_samples ps
    join public.work_orders w on w.id = ps.work_order_id
    join public.project_items i on i.project_id = w.project_id and i.id = p_item
   where ps.id = p_sample;
  if not found then raise exception 'Esa muestra no es de este proyecto.'; end if;
  update public.project_items
     set color_sample_id = p_sample, color_name = btrim(s.name),
         color_family = private.sample_color_family(s.kind), color_code = private.sample_color_code(s.kind, s.official_code)
   where id = p_item;
end;
$$;
revoke all on function public.set_item_color_sample(uuid, uuid) from public, anon;
grant execute on function public.set_item_color_sample(uuid, uuid) to authenticated;

-- Cuando el pintor completa o corrige la muestra (nombre o código), los ítems que la usan se ponen al día
-- (y con ellos sus órdenes en curso, por el trigger de arriba).
create or replace function private.sample_color_to_items()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.name, new.official_code, new.kind) is distinct from (old.name, old.official_code, old.kind) then
    update public.project_items
       set color_name = btrim(new.name), color_family = private.sample_color_family(new.kind),
           color_code = private.sample_color_code(new.kind, new.official_code)
     where color_sample_id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists paint_samples_color_to_items on public.paint_samples;
create trigger paint_samples_color_to_items after update of name, official_code, kind on public.paint_samples
  for each row execute function private.sample_color_to_items();
