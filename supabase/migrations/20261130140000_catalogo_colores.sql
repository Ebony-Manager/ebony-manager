-- Catálogo oficial de colores (la lista del proveedor de pintura: código completo, sin la G de galón) y el historial
-- de usos que se llevaba en el Google Sheet. El color de un ítem se escoge de aquí (o de una muestra aprobada); el
-- historial de colores de Taller muestra, por color, en qué proyectos y piezas se usó (lo viejo y lo nuevo).

create table if not exists public.paint_colors (
  code          text primary key check (code = upper(btrim(code)) and length(code) between 3 and 24),
  name          text not null check (length(btrim(name)) > 0),
  palette_code  text,
  line          text,
  active        boolean not null default true,
  source        text not null default 'proveedor' check (source in ('proveedor', 'confirmado', 'app')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.paint_colors enable row level security;
drop policy if exists "paint_colors_read" on public.paint_colors;
create policy "paint_colors_read" on public.paint_colors for select to authenticated
  using (private.has_module('taller') or private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));
drop policy if exists "paint_colors_admin" on public.paint_colors;
create policy "paint_colors_admin" on public.paint_colors for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create table if not exists public.paint_color_uses (
  id            uuid primary key default gen_random_uuid(),
  color_code    text references public.paint_colors(code) on update cascade on delete set null,
  color_label   text,
  project_id    uuid references public.projects(id) on delete set null,
  project_label text,
  piece         text,
  used_on       date,
  recorded_by   text,
  raw_name      text,
  raw_code      text,
  source        text not null default 'historial' check (source in ('historial')),
  source_ref    text,
  created_at    timestamptz not null default now()
);
create index if not exists paint_color_uses_color_idx on public.paint_color_uses (color_code);
create index if not exists paint_color_uses_project_idx on public.paint_color_uses (project_id);
alter table public.paint_color_uses enable row level security;
drop policy if exists "paint_color_uses_read" on public.paint_color_uses;
create policy "paint_color_uses_read" on public.paint_color_uses for select to authenticated
  using (private.has_module('taller') or private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));
drop policy if exists "paint_color_uses_admin" on public.paint_color_uses;
create policy "paint_color_uses_admin" on public.paint_color_uses for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- El código de una muestra se guarda tal cual lo da el proveedor (mayúsculas, sin espacios; la app lo valida).
create or replace function private.sample_color_code(p_kind text, p_code text)
returns text language sql immutable set search_path = ''
as $$
  select case when nullif(btrim(p_code), '') is null or p_kind = 'chapilla' then null
              else upper(regexp_replace(btrim(p_code), '\s+', '', 'g')) end
$$;

-- Los colores para escoger: el catálogo (con cuántos proyectos lo han usado: historial + ítems) y lo escrito a mano
-- en ítems que no está en el catálogo.
create or replace function public.known_colors()
returns table (name text, code text, family text, projects integer, from_samples boolean)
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
           (select count(distinct u.proj)::integer from uses u where u.code = c.code) as projects, false as from_samples
      from public.paint_colors c where c.active
  ),
  manual as (
    select min(btrim(ic.name)) as name, ic.code, (array_agg(ic.family))[1] as family, count(distinct i.project_id)::integer as projects, false
      from public.project_item_colors ic join public.project_items i on i.id = ic.item_id
     where ic.code is null or not exists (select 1 from public.paint_colors c where c.code = ic.code)
     group by lower(btrim(ic.name)), ic.code
  )
  select * from (select * from cat union all select * from manual) x
   where private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('taller')
   order by projects desc, name
$$;

-- Historial de colores: cada uso de un color (lo viejo del Google Sheet y los colores de los ítems).
create or replace function public.paint_color_history()
returns table (code text, color_name text, project_id uuid, project_name text, piece text, used_on date, source text)
language sql stable security definer set search_path = ''
as $$
  select u.color_code, coalesce(c.name, u.color_label), u.project_id, coalesce(p.name, u.project_label), u.piece, u.used_on, 'historial'
    from public.paint_color_uses u
    left join public.paint_colors c on c.code = u.color_code
    left join public.projects p on p.id = u.project_id
   where private.has_module('taller') or private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')
  union all
  select ic.code, ic.name, i.project_id, p.name, concat_ws(' · ', nullif(btrim(i.area), ''), i.name, nullif(btrim(ic.location), '')),
         (ic.created_at at time zone 'America/Panama')::date, 'item'
    from public.project_item_colors ic
    join public.project_items i on i.id = ic.item_id
    join public.projects p on p.id = i.project_id
   where private.has_module('taller') or private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')
$$;
revoke all on function public.paint_color_history() from public, anon;
grant execute on function public.paint_color_history() to authenticated;
