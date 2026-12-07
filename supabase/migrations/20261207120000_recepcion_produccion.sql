-- Recepción de la producción de los proveedores (dic 2026, con Carlos).
--
-- Héctor (Embalaje) recibe en el taller lo que manda cada proveedor de una orden de producción «Pedida»: coteja pieza
-- por pieza contra la hoja del proveedor (en papel) y anota aquí si llegó completo, si trajo retales, fotos de lo
-- recibido y de la hoja de despacho. Lo que falta o llega dañado es un problema abierto que le avisa a la diseñadora
-- de la orden (quien la creó): ella lo reclama al proveedor y Héctor lo marca resuelto cuando llega la reposición.
-- Con todas las entregas recibidas y sin problemas abiertos, la orden pasa sola a «Recibida» (lista para armar).
--
-- Héctor solo tiene Taller (categoría «recepcion»): no lee las tablas de la orden (montos, cotizaciones). La app le
-- arma su pantalla en el servidor con lo justo (proyecto, proveedor, qué entrega, fecha, despiece, optimización, hoja
-- de ruta) y escribe por él. Diseño, Proyectos y Contratistas leen estas tablas para el bloque «Entregas» de la orden.

-- 1. Estado nuevo de la orden.
alter table public.production_orders drop constraint if exists production_orders_status_check;
alter table public.production_orders add constraint production_orders_status_check
  check (status in ('borrador', 'en_revision', 'por_corregir', 'aprobada', 'pedida', 'recibida', 'en_taller', 'cancelada'));

-- 2. Categoría de Taller «recepcion».
alter table public.allowed_emails drop constraint if exists allowed_emails_taller_kinds;
alter table public.allowed_emails add constraint allowed_emails_taller_kinds
  check (taller_kinds is null or (cardinality(taller_kinds) > 0 and taller_kinds <@ array['cnc', 'muestra', 'recepcion']::text[]));

-- 3. Entregas recibidas: una por proveedor de la orden.
create table if not exists public.production_receptions (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.production_orders(id) on delete cascade,
  supplier_row_id uuid not null unique references public.production_order_suppliers(id) on delete cascade,
  complete        boolean not null,
  retales         text not null check (retales in ('si', 'no', 'na')),
  note            text,
  photos          jsonb not null default '[]'::jsonb,
  received_by     uuid references public.profiles(id) on delete set null,
  received_at     timestamptz not null default now()
);
create index if not exists production_receptions_order_idx on public.production_receptions (order_id);

-- 4. Problemas: falta o dañada (rechazada). La dañada lleva foto de la etiqueta.
create table if not exists public.production_reception_issues (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.production_orders(id) on delete cascade,
  supplier_row_id uuid not null references public.production_order_suppliers(id) on delete cascade,
  kind            text not null check (kind in ('falta', 'danada')),
  description     text not null check (btrim(description) <> ''),
  photos          jsonb not null default '[]'::jsonb,
  status          text not null default 'abierta' check (status in ('abierta', 'reclamada', 'resuelta')),
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  claimed_by      uuid references public.profiles(id) on delete set null,
  claimed_at      timestamptz,
  resolved_by     uuid references public.profiles(id) on delete set null,
  resolved_at     timestamptz,
  resolution_note text
);
create index if not exists production_reception_issues_order_idx on public.production_reception_issues (order_id);

-- Leer: quien ve la orden (Diseño, Proyectos, Contratistas). Escribir: solo la app (servidor), que revisa el permiso.
alter table public.production_receptions enable row level security;
alter table public.production_reception_issues enable row level security;
drop policy if exists production_receptions_read on public.production_receptions;
create policy production_receptions_read on public.production_receptions for select to authenticated
  using (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));
drop policy if exists production_reception_issues_read on public.production_reception_issues;
create policy production_reception_issues_read on public.production_reception_issues for select to authenticated
  using (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));
grant select on public.production_receptions, public.production_reception_issues to authenticated;

-- 5. La orden pasa a «Recibida» (o vuelve a «Pedida») según sus entregas y problemas.
create or replace function private.production_reception_sync(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_done boolean;
begin
  select status into v_status from public.production_orders where id = p_order;
  if v_status not in ('pedida', 'recibida') then return; end if;
  select count(*) > 0
         and bool_and(exists (select 1 from public.production_receptions r where r.supplier_row_id = s.id))
         and not exists (select 1 from public.production_reception_issues i where i.order_id = p_order and i.status <> 'resuelta')
    into v_done
    from public.production_order_suppliers s where s.order_id = p_order;
  if v_status = 'pedida' and v_done then
    update public.production_orders set status = 'recibida' where id = p_order;
  elsif v_status = 'recibida' and not coalesce(v_done, false) then
    update public.production_orders set status = 'pedida' where id = p_order;
  end if;
end; $$;
revoke all on function private.production_reception_sync(uuid) from public, anon, authenticated;

create or replace function private.production_reception_after()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.production_reception_sync(coalesce(new.order_id, old.order_id));
  return null;
end; $$;
drop trigger if exists production_receptions_after on public.production_receptions;
create trigger production_receptions_after after insert or update or delete on public.production_receptions
  for each row execute function private.production_reception_after();
drop trigger if exists production_reception_issues_after on public.production_reception_issues;
create trigger production_reception_issues_after after insert or update of status or delete on public.production_reception_issues
  for each row execute function private.production_reception_after();

-- 6. Avisos a la diseñadora de la orden (si no hay, a los administradores).
insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('recepcion_problema', 'diseno', 'Problema en la recepción', 'Llegó al taller una pieza dañada o faltó algo de un proveedor de tu orden de producción: hay que reclamarlo.', true, 180, true),
  ('orden_recibida', 'diseno', 'Orden recibida en el taller', 'Todo lo de los proveedores de tu orden de producción llegó al taller, sin problemas abiertos.', true, 185, false)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

create or replace function private.production_order_targets(p_order uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select array[o.created_by] from public.production_orders o
      join public.profiles p on p.id = o.created_by where o.id = p_order),
    (select array_agg(p.id) from public.profiles p where p.role = 'admin'))
$$;
revoke all on function private.production_order_targets(uuid) from public, anon, authenticated;

create or replace function private.production_reception_issue_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_order record;
  v_supplier text;
  v_actor_name text;
begin
  select o.id, o.number, o.code, pr.name as project into v_order
    from public.production_orders o join public.projects pr on pr.id = o.project_id where o.id = new.order_id;
  select su.name into v_supplier from public.production_order_suppliers s join public.suppliers su on su.id = s.supplier_id
   where s.id = new.supplier_row_id;
  select coalesce(nullif(btrim(p.full_name), ''), p.email) into v_actor_name from public.profiles p where p.id = new.created_by;
  insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
  values ('recepcion_problema', 'recepcion_problema', 'diseno',
          case when new.kind = 'falta' then 'Falta algo en la recepción' else 'Pieza dañada en la recepción' end,
          v_order.project || ' · ' || v_order.code || ' · ' || coalesce(v_supplier, 'Proveedor') || ': ' || new.description,
          '/diseno/orden/' || new.order_id, new.created_by, v_actor_name, private.production_order_targets(new.order_id));
  return null;
end; $$;
drop trigger if exists production_reception_issues_notice on public.production_reception_issues;
create trigger production_reception_issues_notice after insert on public.production_reception_issues
  for each row execute function private.production_reception_issue_notice();

-- «Recibida»: aviso a la diseñadora (en el after de la orden, junto al historial).
create or replace function private.production_order_received_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_project text;
begin
  if new.status = 'recibida' and old.status is distinct from 'recibida' then
    select name into v_project from public.projects where id = new.project_id;
    insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids)
    values ('orden_recibida', 'orden_recibida', 'diseno', 'Orden recibida en el taller',
            v_project || ' · ' || new.code || ': llegó todo lo de los proveedores. Lista para armar.',
            '/diseno/orden/' || new.id, private.production_order_targets(new.id));
  end if;
  return null;
end; $$;
drop trigger if exists production_orders_received_notice on public.production_orders;
create trigger production_orders_received_notice after update of status on public.production_orders
  for each row execute function private.production_order_received_notice();
