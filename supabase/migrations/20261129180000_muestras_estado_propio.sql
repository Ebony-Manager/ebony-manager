-- Cada muestra de una solicitud tiene su propio estado (como los ítems de un proyecto en Diseño): el pintor marca
-- lista cada una (con su foto y, si es de paleta, su código) y una muestra lista ya se puede aprobar en Diseño,
-- aunque falten otras. La solicitud pasa sola a «en proceso» con la primera lista y a «lista» cuando lo están todas.

alter table public.paint_samples add column if not exists status text not null default 'por_hacer';
alter table public.paint_samples drop constraint if exists paint_samples_status_check;
alter table public.paint_samples add constraint paint_samples_status_check check (status in ('por_hacer', 'listo'));
alter table public.paint_samples add column if not exists done_at timestamptz;

-- Las de solicitudes ya terminadas quedan listas.
update public.paint_samples s set status = 'listo', done_at = coalesce(w.done_at, now())
  from public.work_orders w
 where w.id = s.work_order_id and w.status = 'listo' and s.status <> 'listo';

-- El estado de la solicitud sigue al de sus muestras.
create or replace function private.sample_status_to_order()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_order uuid := coalesce(new.work_order_id, old.work_order_id);
  v_total integer;
  v_done integer;
  v_status text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return null; end if;
  select count(*), count(*) filter (where s.status = 'listo') into v_total, v_done
    from public.paint_samples s where s.work_order_id = v_order;
  select w.status into v_status from public.work_orders w where w.id = v_order;
  if v_status is null or v_status = 'cancelado' or v_total = 0 then return null; end if;
  if v_done = v_total and v_status <> 'listo' then
    update public.work_orders set status = 'listo' where id = v_order;
  elsif v_done < v_total and v_status = 'listo' then
    update public.work_orders set status = 'en_proceso' where id = v_order;
  elsif v_done > 0 and v_status = 'por_hacer' then
    update public.work_orders set status = 'en_proceso' where id = v_order;
  end if;
  return null;
end;
$$;
drop trigger if exists paint_samples_status_to_order on public.paint_samples;
create trigger paint_samples_status_to_order after insert or delete or update of status on public.paint_samples
  for each row execute function private.sample_status_to_order();

-- Para marcar lista una muestra: su foto terminada y, si es de paleta (SW o BM), su código oficial.
create or replace function private.sample_status_before()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'listo' and (tg_op = 'INSERT' or old.status is distinct from 'listo') then
    if not exists (select 1 from public.work_order_files f where f.sample_id = new.id and f.role = 'resultado')
       or (new.kind in ('sherwin_williams', 'benjamin_moore') and coalesce(btrim(new.official_code), '') = '') then
      raise exception 'Para marcarla lista, la muestra necesita la foto terminada y, si es Sherwin Williams o Benjamin Moore, su código oficial.'
        using errcode = 'check_violation';
    end if;
    new.done_at := now();
  end if;
  if new.status <> 'listo' then new.done_at := null; end if;
  return new;
end;
$$;
drop trigger if exists paint_samples_status_before on public.paint_samples;
create trigger paint_samples_status_before before insert or update of status on public.paint_samples
  for each row execute function private.sample_status_before();

-- Para escoger el color de un ítem: el estado es el de la muestra (lista) o, si no, el de la solicitud.
create or replace function public.project_color_samples(p_project uuid)
returns table (id uuid, name text, family text, code text, status text, photo_file_id text, requested_at timestamptz, items integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, btrim(s.name), private.sample_color_family(s.kind), private.sample_color_code(s.kind, s.official_code),
         case when s.status = 'listo' then 'listo' else w.status end,
         (select f.drive_file_id from public.work_order_files f
           where f.sample_id = s.id order by (f.role = 'resultado') desc, f.created_at desc limit 1),
         w.created_at,
         (select count(distinct c.item_id)::integer from public.project_item_colors c where c.sample_id = s.id)
    from public.paint_samples s
    join public.work_orders w on w.id = s.work_order_id
   where w.project_id = p_project and w.status <> 'cancelado'
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('taller'))
   order by (s.status = 'listo') desc, w.created_at desc, s.sort_order
$$;

-- Aprobar en Diseño: basta con que la muestra esté lista.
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
    select ps.name, ps.kind, ps.official_code, ps.status into s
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
