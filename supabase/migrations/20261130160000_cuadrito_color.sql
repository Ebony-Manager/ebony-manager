-- El cuadrito de color: cada color guarda cómo se ve en pantalla (hex, aproximado). Sale de la tabla de paletas
-- (Sherwin-Williams / Benjamin Moore) o de la foto de la muestra terminada. El ítem copia el del catálogo o el de
-- la muestra aprobada.

alter table public.paint_colors add column if not exists hex text;
alter table public.paint_colors drop constraint if exists paint_colors_hex;
alter table public.paint_colors add constraint paint_colors_hex check (hex is null or hex ~ '^#[0-9a-f]{6}$');

alter table public.paint_samples add column if not exists hex text;
alter table public.paint_samples drop constraint if exists paint_samples_hex;
alter table public.paint_samples add constraint paint_samples_hex check (hex is null or hex ~ '^#[0-9a-f]{6}$');

alter table public.project_item_colors add column if not exists hex text;
alter table public.project_item_colors drop constraint if exists project_item_colors_hex;
alter table public.project_item_colors add constraint project_item_colors_hex check (hex is null or hex ~ '^#[0-9a-f]{6}$');

-- Guardar un color del ítem: el hex sale de la muestra o del catálogo (por el código).
create or replace function public.save_item_color(
  p_id uuid, p_item uuid, p_location text, p_name text, p_code text, p_family text, p_sample uuid
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s record;
  v_id uuid;
  v_hex text;
begin
  if not (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')) then
    raise exception 'Sin permiso';
  end if;
  if p_sample is not null then
    select ps.name, ps.kind, ps.official_code, ps.status, ps.hex into s
      from public.paint_samples ps
      join public.work_orders w on w.id = ps.work_order_id
      join public.project_items i on i.project_id = w.project_id and i.id = p_item
     where ps.id = p_sample;
    if not found then raise exception 'Esa muestra no es de este proyecto.'; end if;
    if s.status <> 'listo' then raise exception 'Esa muestra todavía no está lista: se aprueba cuando el pintor la termine.'; end if;
    p_name := btrim(s.name);
    p_family := private.sample_color_family(s.kind);
    p_code := private.sample_color_code(s.kind, s.official_code);
    v_hex := s.hex;
  end if;
  if nullif(btrim(p_name), '') is null then raise exception 'Falta el nombre del color.'; end if;
  v_hex := coalesce(v_hex, (select c.hex from public.paint_colors c where c.code = nullif(btrim(p_code), '')));
  if p_id is null then
    insert into public.project_item_colors (item_id, sort_order, location, name, code, family, sample_id, hex)
    values (p_item, coalesce((select max(sort_order) + 1 from public.project_item_colors where item_id = p_item), 0),
            nullif(btrim(p_location), ''), btrim(p_name), nullif(btrim(p_code), ''), p_family, p_sample, v_hex)
    returning id into v_id;
  else
    update public.project_item_colors
       set location = nullif(btrim(p_location), ''), name = btrim(p_name), code = nullif(btrim(p_code), ''),
           family = p_family, sample_id = p_sample, hex = v_hex
     where id = p_id and item_id = p_item
    returning id into v_id;
    if v_id is null then raise exception 'Ese color ya no existe.'; end if;
  end if;
  return v_id;
end;
$$;

-- Cuando la muestra cambia (nombre, código, foto → hex), los colores que salieron de ella se ponen al día.
create or replace function private.sample_color_to_items()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.name, new.official_code, new.kind, new.hex) is distinct from (old.name, old.official_code, old.kind, old.hex) then
    update public.project_item_colors
       set name = btrim(new.name), family = private.sample_color_family(new.kind),
           code = private.sample_color_code(new.kind, new.official_code), hex = new.hex
     where sample_id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists paint_samples_color_to_items on public.paint_samples;
create trigger paint_samples_color_to_items after update of name, official_code, kind, hex on public.paint_samples
  for each row execute function private.sample_color_to_items();

-- Las muestras del proyecto para escoger, con su cuadrito.
drop function if exists public.project_color_samples(uuid);
create function public.project_color_samples(p_project uuid)
returns table (id uuid, name text, family text, code text, status text, photo_file_id text, requested_at timestamptz, items integer, hex text)
language sql stable security definer set search_path = ''
as $$
  select s.id, btrim(s.name), private.sample_color_family(s.kind), private.sample_color_code(s.kind, s.official_code),
         case when s.status = 'listo' then 'listo' else w.status end,
         (select f.drive_file_id from public.work_order_files f
           where f.sample_id = s.id order by (f.role = 'resultado') desc, f.created_at desc limit 1),
         w.created_at,
         (select count(distinct c.item_id)::integer from public.project_item_colors c where c.sample_id = s.id),
         s.hex
    from public.paint_samples s
    join public.work_orders w on w.id = s.work_order_id
   where w.project_id = p_project and w.status <> 'cancelado'
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('taller'))
   order by (s.status = 'listo') desc, w.created_at desc, s.sort_order
$$;
revoke all on function public.project_color_samples(uuid) from public, anon;
grant execute on function public.project_color_samples(uuid) to authenticated;

-- Los colores para escoger, con su cuadrito.
drop function if exists public.known_colors();
create function public.known_colors()
returns table (name text, code text, family text, projects integer, from_samples boolean, hex text)
language sql stable security definer set search_path = ''
as $$
  with uses as (
    select u.color_code as code, coalesce(u.project_id::text, lower(u.project_label)) as proj from public.paint_color_uses u where u.color_code is not null
    union
    select ic.code, i.project_id::text from public.project_item_colors ic join public.project_items i on i.id = ic.item_id where ic.code is not null
  ),
  cat as (
    select c.name, c.code, case when c.code ~ '\.6501\.' then 'base_6501' when c.code ~ '\.7666\.' then 'metalizado_7666'
                                when c.code ~ '\.TEXT\.' then 'texturizado' else 'otro' end as family,
           (select count(distinct u.proj)::integer from uses u where u.code = c.code) as projects, false as from_samples, c.hex
      from public.paint_colors c where c.active
  ),
  manual as (
    select min(btrim(ic.name)) as name, ic.code, (array_agg(ic.family))[1] as family, count(distinct i.project_id)::integer as projects, false,
           (array_agg(ic.hex) filter (where ic.hex is not null))[1]
      from public.project_item_colors ic join public.project_items i on i.id = ic.item_id
     where ic.code is null or not exists (select 1 from public.paint_colors c where c.code = ic.code)
     group by lower(btrim(ic.name)), ic.code
  )
  select * from (select * from cat union all select * from manual) x
   where private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('taller')
   order by projects desc, name
$$;
revoke all on function public.known_colors() from public, anon;
grant execute on function public.known_colors() to authenticated;
