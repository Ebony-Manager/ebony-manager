-- Reservas de material: tableros comprados por adelantado a un proveedor (casi siempre para un proyecto, a veces para
-- varios) que se van usando en las órdenes de producción. Cada reserva tiene sus tableros (nombre, espesor, cantidad y
-- costo por tablero). Al usar tableros en una orden se descuentan al momento; si se quitan o la orden se borra,
-- vuelven. Nunca se usa más de lo que queda. Permiso: Diseño, Proyectos o Contratistas (las crea cualquiera de ellos).

create table if not exists public.material_reserves (
  id           uuid primary key default gen_random_uuid(),
  supplier_id  uuid not null references public.suppliers(id),
  reserved_on  date not null default (now() at time zone 'America/Panama')::date,
  reference    text,
  notes        text,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists material_reserves_supplier_idx on public.material_reserves (supplier_id);

-- Para qué proyectos es (uno, varios o ninguno).
create table if not exists public.material_reserve_projects (
  reserve_id  uuid not null references public.material_reserves(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  primary key (reserve_id, project_id)
);
create index if not exists material_reserve_projects_project_idx on public.material_reserve_projects (project_id);

-- Sus tableros.
create table if not exists public.material_reserve_lines (
  id               uuid primary key default gen_random_uuid(),
  reserve_id       uuid not null references public.material_reserves(id) on delete cascade,
  board            text not null check (length(btrim(board)) > 0),
  thickness_mm     numeric(4, 1) not null check (thickness_mm in (6, 9, 12, 15, 16, 18, 19, 25, 36)),
  quantity         numeric(10, 2) not null check (quantity > 0),
  unit_cost_cents  integer not null default 0 check (unit_cost_cents >= 0),
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now()
);
create index if not exists material_reserve_lines_reserve_idx on public.material_reserve_lines (reserve_id);

-- Lo que cada orden usa de cada tablero (se guarda el costo del momento).
create table if not exists public.production_order_reserve_uses (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.production_orders(id) on delete cascade,
  line_id          uuid not null references public.material_reserve_lines(id) on delete restrict,
  quantity         numeric(10, 2) not null check (quantity > 0),
  unit_cost_cents  integer not null default 0,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  unique (order_id, line_id)
);
create index if not exists production_order_reserve_uses_line_idx on public.production_order_reserve_uses (line_id);

-- Nunca más de lo que queda: al usar (o cambiar lo usado) y al bajar la cantidad de un tablero de la reserva.
create or replace function private.reserve_use_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_qty numeric;
  v_used numeric;
begin
  select quantity into v_qty from public.material_reserve_lines where id = new.line_id for update;
  select coalesce(sum(quantity), 0) into v_used from public.production_order_reserve_uses
   where line_id = new.line_id and id is distinct from new.id;
  if v_used + new.quantity > v_qty then
    raise exception 'De ese tablero solo quedan % en la reserva.', trim(to_char(v_qty - v_used, 'FM999990.##'));
  end if;
  return new;
end; $$;
drop trigger if exists production_order_reserve_uses_check on public.production_order_reserve_uses;
create trigger production_order_reserve_uses_check before insert or update of quantity, line_id on public.production_order_reserve_uses
  for each row execute function private.reserve_use_check();

create or replace function private.reserve_line_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_used numeric;
begin
  select coalesce(sum(quantity), 0) into v_used from public.production_order_reserve_uses where line_id = new.id;
  if new.quantity < v_used then
    raise exception 'De ese tablero ya se usaron % en órdenes: la cantidad no puede ser menor.', trim(to_char(v_used, 'FM999990.##'));
  end if;
  return new;
end; $$;
drop trigger if exists material_reserve_lines_check on public.material_reserve_lines;
create trigger material_reserve_lines_check before update of quantity on public.material_reserve_lines
  for each row execute function private.reserve_line_check();

-- Permisos.
do $$
declare t text;
begin
  foreach t in array array['material_reserves', 'material_reserve_projects', 'material_reserve_lines', 'production_order_reserve_uses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_access', t);
    execute format($p$create policy %I on public.%I for all to authenticated
      using (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))
      with check (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))$p$, t || '_access', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Los nombres de los proyectos de una reserva, para quien no ve todos los proyectos (las diseñadoras ven los suyos).
create or replace function public.material_reserve_project_names()
returns table (reserve_id uuid, project_id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select rp.reserve_id, p.id, p.name
    from public.material_reserve_projects rp
    join public.projects p on p.id = rp.project_id
   where private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')
$$;
revoke all on function public.material_reserve_project_names() from public, anon;
grant execute on function public.material_reserve_project_names() to authenticated;

-- Las órdenes que usaron cada tablero (número y proyecto), para el historial de la reserva.
create or replace function public.material_reserve_use_list()
returns table (line_id uuid, order_id uuid, order_number integer, project_name text, quantity numeric)
language sql stable security definer set search_path = ''
as $$
  select u.line_id, o.id, o.number, p.name, u.quantity
    from public.production_order_reserve_uses u
    join public.production_orders o on o.id = u.order_id
    join public.projects p on p.id = o.project_id
   where private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')
$$;
revoke all on function public.material_reserve_use_list() from public, anon;
grant execute on function public.material_reserve_use_list() to authenticated;
