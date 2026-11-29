-- Un ítem puede llevar varios colores (mueble multicolor): cada uno con dónde va (Puertas, Estructura…; vacío =
-- todo el mueble) y, si salió de una muestra del proyecto, esa muestra (aprobada al escogerla; solo si está lista).
-- La orden de producción arma su color con todos. Reemplaza el color único de project_items (color_*), que queda
-- sin uso.
-- Además: tipo de muestra «Igualar pieza del cliente» (sin código de paleta; el nombre se inventa al pedirla).

-- 1. Tipo de muestra nuevo.
alter table public.paint_samples drop constraint if exists paint_samples_kind_check;
alter table public.paint_samples add constraint paint_samples_kind_check check (kind in ('sherwin_williams', 'benjamin_moore', 'chapilla', 'otro', 'igualar'));

-- 2. Los colores del ítem.
create table if not exists public.project_item_colors (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.project_items(id) on delete cascade,
  sort_order  integer not null default 0,
  location    text,
  name        text not null check (length(btrim(name)) > 0),
  code        text,
  family      text check (family is null or family in ('base_6501', 'metalizado_7666', 'sherwin_williams', 'benjamin_moore', 'ncs', 'texturizado', 'chapilla', 'otro')),
  sample_id   uuid references public.paint_samples(id) on delete set null,
  created_by  uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists project_item_colors_item_idx on public.project_item_colors (item_id, sort_order);
create index if not exists project_item_colors_sample_idx on public.project_item_colors (sample_id) where sample_id is not null;
alter table public.project_item_colors enable row level security;
drop policy if exists "project_item_colors_access" on public.project_item_colors;
create policy "project_item_colors_access" on public.project_item_colors for all to authenticated
  using (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))
  with check (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));

-- Lo que ya hubiera con el color único.
insert into public.project_item_colors (item_id, name, code, family, sample_id)
select i.id, btrim(i.color_name), nullif(btrim(i.color_code), ''), i.color_family, i.color_sample_id
  from public.project_items i
 where nullif(btrim(i.color_name), '') is not null
   and not exists (select 1 from public.project_item_colors c where c.item_id = i.id);

-- 3. Tipo y código de una muestra (igualar = sin código de paleta).
create or replace function private.sample_color_family(p_kind text)
returns text language sql immutable set search_path = ''
as $$ select case p_kind when 'sherwin_williams' then 'sherwin_williams' when 'benjamin_moore' then 'benjamin_moore'
                         when 'chapilla' then 'chapilla' else 'otro' end $$;

-- 4. El color de la orden: «Puertas: Gris coco · 6501.1622 / Estructura: …» (uno sin ubicación: solo el color).
create or replace function private.item_colors_label(p_item uuid)
returns text language sql stable set search_path = ''
as $$
  select nullif(string_agg(
           concat_ws(': ', nullif(btrim(c.location), ''), concat_ws(' · ', btrim(c.name), nullif(btrim(c.code), ''))),
           ' / ' order by c.sort_order, c.created_at), '')
    from public.project_item_colors c
   where c.item_id = p_item
$$;

create or replace function private.item_colors_to_orders()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_item uuid := coalesce(new.item_id, old.item_id);
begin
  update public.production_order_items oi
     set color = private.item_colors_label(v_item)
    from public.production_orders o
   where oi.item_id = v_item and o.id = oi.order_id and o.status in ('borrador', 'en_revision', 'por_corregir');
  if tg_op = 'UPDATE' and new.item_id is distinct from old.item_id then
    update public.production_order_items oi
       set color = private.item_colors_label(old.item_id)
      from public.production_orders o
     where oi.item_id = old.item_id and o.id = oi.order_id and o.status in ('borrador', 'en_revision', 'por_corregir');
  end if;
  return null;
end;
$$;
drop trigger if exists project_item_colors_to_orders on public.project_item_colors;
create trigger project_item_colors_to_orders after insert or update or delete on public.project_item_colors
  for each row execute function private.item_colors_to_orders();

-- El color único ya no se usa: fuera su trigger.
drop trigger if exists project_items_color_to_orders on public.project_items;

-- 5. Guardar un color del ítem (nuevo o cambiar uno). Con muestra: debe ser del proyecto y estar lista (escogerla
-- es aprobarla); el nombre, tipo y código salen de ella.
create or replace function public.save_item_color(
  p_id uuid, p_item uuid, p_location text, p_name text, p_code text, p_family text, p_sample uuid
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s record;
  v_id uuid;
begin
  if not (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')) then
    raise exception 'Sin permiso';
  end if;
  if p_sample is not null then
    select ps.name, ps.kind, ps.official_code, w.status into s
      from public.paint_samples ps
      join public.work_orders w on w.id = ps.work_order_id
      join public.project_items i on i.project_id = w.project_id and i.id = p_item
     where ps.id = p_sample;
    if not found then raise exception 'Esa muestra no es de este proyecto.'; end if;
    if s.status <> 'listo' then raise exception 'Esa muestra todavía no está lista: se aprueba cuando el pintor la termine.'; end if;
    p_name := btrim(s.name);
    p_family := private.sample_color_family(s.kind);
    p_code := private.sample_color_code(s.kind, s.official_code);
  end if;
  if nullif(btrim(p_name), '') is null then raise exception 'Falta el nombre del color.'; end if;
  if p_id is null then
    insert into public.project_item_colors (item_id, sort_order, location, name, code, family, sample_id)
    values (p_item, coalesce((select max(sort_order) + 1 from public.project_item_colors where item_id = p_item), 0),
            nullif(btrim(p_location), ''), btrim(p_name), nullif(btrim(p_code), ''), p_family, p_sample)
    returning id into v_id;
  else
    update public.project_item_colors
       set location = nullif(btrim(p_location), ''), name = btrim(p_name), code = nullif(btrim(p_code), ''),
           family = p_family, sample_id = p_sample
     where id = p_id and item_id = p_item
    returning id into v_id;
    if v_id is null then raise exception 'Ese color ya no existe.'; end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.save_item_color(uuid, uuid, text, text, text, text, uuid) from public, anon;
grant execute on function public.save_item_color(uuid, uuid, text, text, text, text, uuid) to authenticated;

-- 6. Cuando el pintor completa o corrige una muestra, los colores que salieron de ella se ponen al día.
create or replace function private.sample_color_to_items()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.name, new.official_code, new.kind) is distinct from (old.name, old.official_code, old.kind) then
    update public.project_item_colors
       set name = btrim(new.name), family = private.sample_color_family(new.kind),
           code = private.sample_color_code(new.kind, new.official_code)
     where sample_id = new.id;
  end if;
  return null;
end;
$$;

-- 7. Las muestras del proyecto para escoger (cuántos ítems ya la usan, ahora de la lista de colores).
create or replace function public.project_color_samples(p_project uuid)
returns table (id uuid, name text, family text, code text, status text, photo_file_id text, requested_at timestamptz, items integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, btrim(s.name), private.sample_color_family(s.kind), private.sample_color_code(s.kind, s.official_code), w.status,
         (select f.drive_file_id from public.work_order_files f
           where f.sample_id = s.id order by (f.role = 'resultado') desc, f.created_at desc limit 1),
         w.created_at,
         (select count(distinct c.item_id)::integer from public.project_item_colors c where c.sample_id = s.id)
    from public.paint_samples s
    join public.work_orders w on w.id = s.work_order_id
   where w.project_id = p_project and w.status <> 'cancelado'
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('taller'))
   order by (w.status = 'listo') desc, w.created_at desc, s.sort_order
$$;

-- 8. Los colores ya usados: de la lista de colores de los ítems y de las muestras.
create or replace function public.known_colors()
returns table (name text, code text, family text, projects integer, from_samples boolean)
language sql stable security definer set search_path = ''
as $$
  with c as (
    select btrim(ic.name) as name, nullif(btrim(ic.code), '') as code, ic.family, i.project_id, false as sample
      from public.project_item_colors ic
      join public.project_items i on i.id = ic.item_id
    union all
    select btrim(s.name), private.sample_color_code(s.kind, s.official_code), private.sample_color_family(s.kind), w.project_id, true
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
