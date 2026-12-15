-- Al pedir una muestra de paleta (SW 6050, BM HC-139, RAL 9001…), avisar si ese color ya se hizo o se usó antes,
-- para buscar esa muestra en vez de mandar a hacer pintura otra vez. Busca por el código de paleta en:
--   · muestras pedidas antes (paint_samples: el código va en el nombre, «Abalone Shell (SW 6050)»),
--   · el historial de colores (paint_color_uses, vía el catálogo paint_colors.palette_code),
--   · los colores de los ítems de Diseño (project_item_colors).
-- Solo proyecto, pieza, fecha y si la muestra está lista: lo ve quien pide muestras aunque no vea esas solicitudes.

create or replace function private.palette_key(p text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g'))
$$;

-- Los códigos de paleta que aparecen en un texto, ya normalizados («Abalone Shell (SW 6050)» → {SW6050}).
create or replace function private.palette_codes_in(p text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(private.palette_key(m[1])), '{}')
    from regexp_matches(upper(coalesce(p, '')), '((?:SW|BM|RAL)\s*(?:[A-Z]{1,2}-)?\s*\d{2,4}(?:-\d{2})?)(?![0-9])', 'g') as m
$$;

create or replace function public.prior_color_uses(p_palette text, p_exclude_work_order uuid default null)
returns table (source text, project_name text, piece text, used_on date, status text)
language sql stable security definer set search_path = '' as $$
  -- Solo quien trabaja con muestras o colores (Taller, Diseño); a los demás no les devuelve nada.
  with k as (select private.palette_key(p_palette) as key where private.has_module('taller') or private.has_module('diseno')),
  codes as (select c.code from public.paint_colors c, k where private.palette_key(c.palette_code) = k.key)
  (
    select 'muestra', p.name, s.name, (s.created_at at time zone 'America/Panama')::date, s.status
      from public.paint_samples s
      join public.work_orders w on w.id = s.work_order_id
      left join public.projects p on p.id = w.project_id, k
     where k.key = any (private.palette_codes_in(s.name) || private.palette_codes_in(s.official_code))
       and w.id is distinct from p_exclude_work_order and w.status <> 'cancelado'
    union all
    select 'proyecto', coalesce(p.name, u.project_label), u.piece, u.used_on, null
      from public.paint_color_uses u
      left join public.projects p on p.id = u.project_id, k
     where u.color_code in (select code from codes) or k.key = any (private.palette_codes_in(u.raw_name))
    union all
    select 'proyecto', p.name, concat_ws(' · ', nullif(btrim(i.area), ''), i.name), (ic.created_at at time zone 'America/Panama')::date, null
      from public.project_item_colors ic
      join public.project_items i on i.id = ic.item_id
      join public.projects p on p.id = i.project_id, k
     where ic.code in (select code from codes) or k.key = any (private.palette_codes_in(ic.name) || private.palette_codes_in(ic.code))
  )
  order by 4 desc nulls last
  limit 8
$$;

revoke all on function public.prior_color_uses(text, uuid) from public, anon;
grant execute on function public.prior_color_uses(text, uuid) to authenticated;
