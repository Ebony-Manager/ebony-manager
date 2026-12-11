-- Inventario de retales (Carlos, 11 dic): cuando el proveedor de corte manda retales con la orden, Héctor (Recepción)
-- anota cada uno —material o color, espesor, largo × ancho en mm y cuántos— y quedan en Almacén → Retales, disponibles
-- para otro trabajo. Ahí se marcan usados (en qué proyecto) o descartados. Almacén también puede anotar uno a mano.
-- Leer: Almacén, Diseño, Proyectos o Taller. Escribir: Almacén (la pantalla); lo de Recepción lo escribe la app.

create table if not exists public.inventory_offcuts (
  id               uuid primary key default gen_random_uuid(),
  material         text not null check (btrim(material) <> ''),
  thickness_mm     numeric(6, 1) check (thickness_mm is null or thickness_mm > 0),
  length_mm        numeric(8, 1) not null check (length_mm > 0),
  width_mm         numeric(8, 1) not null check (width_mm > 0),
  qty              integer not null default 1 check (qty > 0),
  notes            text,
  status           text not null default 'disponible' check (status in ('disponible', 'usado', 'descartado')),
  -- De dónde salió (si vino con una orden de producción).
  order_id         uuid references public.production_orders(id) on delete set null,
  supplier_row_id  uuid references public.production_order_suppliers(id) on delete set null,
  created_by       uuid references public.profiles(id) on delete set null,
  created_by_name  text,
  created_at       timestamptz not null default now(),
  -- Al usarlo o descartarlo.
  used_project_id  uuid references public.projects(id) on delete set null,
  closed_by        uuid references public.profiles(id) on delete set null,
  closed_by_name   text,
  closed_at        timestamptz,
  closed_note      text
);
create index if not exists inventory_offcuts_status_idx on public.inventory_offcuts (status, material);
create index if not exists inventory_offcuts_supplier_row_idx on public.inventory_offcuts (supplier_row_id);

alter table public.inventory_offcuts enable row level security;
drop policy if exists inventory_offcuts_read on public.inventory_offcuts;
create policy inventory_offcuts_read on public.inventory_offcuts for select to authenticated
  using (private.has_module('almacen') or private.has_module('diseno') or private.has_module('proyectos') or private.has_module('taller'));
drop policy if exists inventory_offcuts_write on public.inventory_offcuts;
create policy inventory_offcuts_write on public.inventory_offcuts for all to authenticated
  using (private.has_module('almacen')) with check (private.has_module('almacen'));
grant select, insert, update, delete on public.inventory_offcuts to authenticated;
