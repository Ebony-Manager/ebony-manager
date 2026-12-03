-- Herrajes de la orden de producción, conectados con Almacén:
--  · La diseñadora escoge del inventario (artículo y su variante, sin ver costo) o pide una compra especial.
--  · Al aprobar la orden: lo especial se vuelve solo una solicitud de compra para el proyecto (al recibirla cae en
--    Apartados, como ya pasa hoy); lo del inventario queda «por apartar» y a Almacén le llega el aviso.
--  · La solicitud automática del inventario cuenta lo que deben las órdenes aprobadas: si lo que hay no alcanza
--    para las órdenes más el mínimo, pide «pedir hasta» − existencia + lo que deben las órdenes (sin mínimo: solo
--    lo que falta para las órdenes). Cae sola al aprobar la orden.
--  · Almacén aparta: se descuenta del inventario (con su costo) y queda en los Apartados del proyecto con su
--    ubicación (gaveta…). Si no alcanza, aparta lo que hay; cuando llega la compra, le avisa y completa el apartado.

-- 1. La línea de herraje: su variante, cuánto se apartó y la solicitud de compra que la cubre.
alter table public.production_order_hardware add column if not exists variant_id uuid references public.inventory_variants(id) on delete set null;
alter table public.production_order_hardware add column if not exists reserved_qty numeric not null default 0 check (reserved_qty >= 0);
alter table public.production_order_hardware add column if not exists request_id uuid references public.purchase_requests(id) on delete set null;

-- 2. Apartados que salen del inventario (con su línea de herraje) y su movimiento de inventario.
alter table public.project_stored_items drop constraint if exists project_stored_items_origin_check;
alter table public.project_stored_items add constraint project_stored_items_origin_check
  check (origin in ('compra', 'directa', 'cliente', 'inventario'));
alter table public.project_stored_items add column if not exists hardware_line_id uuid references public.production_order_hardware(id) on delete set null;

alter table public.inventory_movements add column if not exists stored_item_id uuid references public.project_stored_items(id) on delete restrict;
alter table public.inventory_movements drop constraint if exists inventory_movements_source;
alter table public.inventory_movements add constraint inventory_movements_source
  check (num_nonnulls(issue_id, purchase_line_id, adjustment_id, stored_item_id) = 1);

-- Lo apartado del inventario no se borra a mano (tiene su movimiento): se entrega o se corrige con un ajuste.
drop policy if exists "project_stored_items_delete" on public.project_stored_items;
create policy "project_stored_items_delete" on public.project_stored_items for delete to authenticated
  using (private.can_stored_items() and origin in ('directa', 'cliente'));

-- 3. Para escoger en la orden: cada variante de los herrajes del inventario (sin costo).
create or replace function public.hardware_variant_options()
returns table (variant_id uuid, item_id uuid, name text, variant text, unit text, category text, stock numeric)
language sql stable security definer set search_path = ''
as $$
  select v.id, i.id, i.name, nullif(btrim(v.label), ''), i.unit, c.name, v.stock_qty
    from public.inventory_variants v
    join public.inventory_items i on i.id = v.item_id
    left join public.inventory_categories c on c.id = i.category_id
   where v.active and i.active
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('almacen'))
   order by (c.name = 'Herrajería') desc nulls last, c.name, i.name, v.sort_order
$$;
revoke all on function public.hardware_variant_options() from public, anon;
grant execute on function public.hardware_variant_options() to authenticated;

-- 4. Al aprobar la orden: las compras especiales pasan a solicitudes para el proyecto, y aviso a Almacén.
insert into public.notification_types (key, module, title, description, default_push, sort_order) values
  ('herrajes_por_apartar', 'almacen', 'Herrajes por apartar', 'Se aprobó una orden de producción con herrajes del inventario para apartar.', true, 180)
on conflict (key) do update set module = excluded.module, title = excluded.title,
  description = excluded.description, default_push = excluded.default_push, sort_order = excluded.sort_order;

create or replace function private.production_order_hardware_on_approve()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_project text;
  v_label text;
  h record;
  v_req uuid;
  v_targets uuid[];
begin
  if new.status <> 'aprobada' or old.status = 'aprobada' then return null; end if;
  select name into v_project from public.projects where id = new.project_id;
  v_label := 'Orden ' || new.number || ' · ' || coalesce(v_project, '');

  for h in select * from public.production_order_hardware where order_id = new.id and source = 'especial' and request_id is null loop
    insert into public.purchase_requests (description, qty, unit, project_id, reason, for_project, created_by)
    values (h.description, h.quantity, h.unit, new.project_id,
            left(v_label || coalesce(' · ' || nullif(btrim(h.notes), ''), ''), 500), true, new.created_by)
    returning id into v_req;
    update public.production_order_hardware set request_id = v_req where id = h.id;
  end loop;

  if exists (select 1 from public.production_order_hardware where order_id = new.id and source = 'inventario') then
    select array_agg(p.id) into v_targets from public.profiles p where 'almacen' = any (p.modules);
    if v_targets is not null then
      insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids)
      values ('herrajes_por_apartar', 'herrajes_por_apartar', 'almacen', 'Herrajes por apartar', v_label,
              '/almacen/guardado#apartar', v_targets);
    end if;
  end if;
  return null;
end; $$;
drop trigger if exists production_orders_hardware_on_approve on public.production_orders;
create trigger production_orders_hardware_on_approve after update of status on public.production_orders
  for each row execute function private.production_order_hardware_on_approve();

-- 5. Lo que deben las órdenes aprobadas de cada variante (todavía sin apartar).
create or replace function private.hardware_owed(p_variant uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(h.quantity - h.reserved_qty), 0)
    from public.production_order_hardware h
    join public.production_orders o on o.id = h.order_id
   where h.variant_id = p_variant and h.source = 'inventario' and h.reserved_qty < h.quantity
     and o.status in ('aprobada', 'pedida', 'en_taller')
$$;
revoke all on function private.hardware_owed(uuid) from public, anon, authenticated;

-- 6. La solicitud automática ahora también cuenta lo que deben las órdenes. Sin órdenes pendientes funciona
--    igual que antes (mínimo y «pedir hasta», con su presentación de compra).
create or replace function private.inventory_sync_reorder(p_variant uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.inventory_variants;
  v_item public.inventory_items;
  v_req public.purchase_requests;
  v_owed numeric;
  v_open numeric := 0;
  v_free numeric;
  v_target numeric;
  v_needed boolean;
  v_need numeric;
  v_pack numeric;
  v_qty numeric;
  v_reason text;
begin
  select * into v from public.inventory_variants where id = p_variant;
  if not found then return; end if;
  select * into v_item from public.inventory_items where id = v.item_id;

  select * into v_req from public.purchase_requests
   where variant_id = v.id and auto and status = 'pendiente'
   order by created_at limit 1;

  v_owed := private.hardware_owed(v.id);
  -- Con órdenes pendientes cuenta también lo que ya viene en otras solicitudes (pedidas o a mano).
  if v_owed > 0 then
    select coalesce(sum(r.qty), 0) into v_open from public.purchase_requests r
     where r.variant_id = v.id and r.status in ('pendiente', 'pedido') and r.id is distinct from v_req.id;
  end if;
  v_free := greatest(v.stock_qty, 0) + v_open - v_owed;
  v_target := case when v.min_qty > 0 then coalesce(v.reorder_qty, v.min_qty * 2) else 0 end;
  v_needed := v.active and v_item.active and ((v.min_qty > 0 and v_free <= v.min_qty) or v_free < 0);
  v_reason := case when v_owed > 0 then 'Para órdenes de producción' || case when v.min_qty > 0 then ' y mínimo' else '' end else 'Llegó al mínimo' end;

  v_need := greatest(v_target - v_free, case when v_item.allows_decimals then 0.01 else 1 end);
  v_pack := private.inventory_pack_qty(v.id, v_req.supplier_id);
  v_qty := trim_scale(case when v_pack > 1 then ceil(v_need / v_pack) * v_pack else v_need end);

  if v_req.id is not null then
    if v_needed then
      update public.purchase_requests set qty = v_qty, reason = v_reason
       where id = v_req.id and (qty is distinct from v_qty or reason is distinct from v_reason);
    else
      update public.purchase_requests set status = 'cancelado' where id = v_req.id;
    end if;
    return;
  end if;

  if not v_needed then return; end if;
  -- Sin órdenes pendientes, como antes: si ya hay una abierta, no se pide otra.
  if v_owed = 0 and exists (select 1 from public.purchase_requests r where r.variant_id = v.id and r.status in ('pendiente', 'pedido')) then return; end if;
  insert into public.purchase_requests (variant_id, qty, unit, reason, auto, created_by, created_by_name)
  values (v.id, v_qty, v_item.unit, v_reason, true, null, 'Automática');
end;
$$;
revoke all on function private.inventory_sync_reorder(uuid) from public, anon, authenticated;

-- Se recalcula cuando cambia una línea de herraje (cantidad, variante, lo apartado) y cuando la orden cambia de
-- estado (al aprobarse, al cancelarse).
create or replace function private.hardware_line_sync_reorder()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and old.variant_id is not null then perform private.inventory_sync_reorder(old.variant_id); end if;
  if tg_op <> 'DELETE' and new.variant_id is not null and (tg_op = 'INSERT' or new.variant_id is distinct from old.variant_id) then
    perform private.inventory_sync_reorder(new.variant_id);
  end if;
  return null;
end; $$;
drop trigger if exists production_order_hardware_reorder on public.production_order_hardware;
create trigger production_order_hardware_reorder
  after insert or delete or update of variant_id, quantity, reserved_qty, source on public.production_order_hardware
  for each row execute function private.hardware_line_sync_reorder();

create or replace function private.production_order_sync_reorder()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  if new.status is not distinct from old.status then return null; end if;
  for r in select distinct variant_id from public.production_order_hardware
            where order_id = new.id and source = 'inventario' and variant_id is not null loop
    perform private.inventory_sync_reorder(r.variant_id);
  end loop;
  return null;
end; $$;
drop trigger if exists production_orders_sync_reorder on public.production_orders;
create trigger production_orders_sync_reorder after update of status on public.production_orders
  for each row execute function private.production_order_sync_reorder();

-- 7. Apartar (Almacén): descuenta del inventario, deja el apartado con su ubicación y su costo. Lo que falta ya lo
--    pide la solicitud automática.
create or replace function public.reserve_order_hardware(p_line uuid, p_qty numeric, p_location text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  h record;
  o record;
  v record;
  v_left numeric;
  v_item uuid;
begin
  if not private.has_module('almacen') then raise exception 'Sin permiso de Almacén.'; end if;
  select * into h from public.production_order_hardware where id = p_line for update;
  if not found or h.source <> 'inventario' or h.variant_id is null then raise exception 'Ese herraje no es del inventario.'; end if;
  select * into o from public.production_orders where id = h.order_id;
  if o.status not in ('aprobada', 'pedida', 'en_taller') then raise exception 'La orden todavía no está aprobada.'; end if;
  v_left := h.quantity - h.reserved_qty;
  if v_left <= 0 then raise exception 'Ese herraje ya está apartado completo.'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > v_left then raise exception 'Se pueden apartar hasta %.', trim_scale(v_left); end if;
  if nullif(btrim(p_location), '') is null then raise exception 'Escribe dónde queda guardado.'; end if;

  select vv.stock_qty, i.name || coalesce(' · ' || nullif(btrim(vv.label), ''), '') as name, i.unit, i.allows_decimals, c.unit_cost_cents
    into v
    from public.inventory_variants vv join public.inventory_items i on i.id = vv.item_id
    left join public.inventory_costs c on c.variant_id = vv.id
   where vv.id = h.variant_id;
  if p_qty > v.stock_qty then raise exception 'En el inventario solo hay %.', trim_scale(greatest(v.stock_qty, 0)); end if;
  if not v.allows_decimals and p_qty <> trunc(p_qty) then raise exception 'Ese producto no se aparta en fracciones.'; end if;

  insert into public.project_stored_items (project_id, description, qty, unit, origin, location, notes, hardware_line_id)
  values (o.project_id, v.name, p_qty, v.unit, 'inventario', btrim(p_location), 'Orden ' || o.number, h.id)
  returning id into v_item;
  insert into public.inventory_movements (variant_id, kind, qty, stored_item_id) values (h.variant_id, 'salida', -p_qty, v_item);
  if v.unit_cost_cents is not null then
    insert into public.project_stored_item_costs (item_id, total_cents) values (v_item, round(p_qty * v.unit_cost_cents));
  end if;
  update public.production_order_hardware set reserved_qty = reserved_qty + p_qty where id = h.id;
  return v_item;
end; $$;
revoke all on function public.reserve_order_hardware(uuid, numeric, text) from public, anon;
grant execute on function public.reserve_order_hardware(uuid, numeric, text) to authenticated;

-- Cuando llega una compra de algo que deben órdenes, aviso a Almacén para completar el apartado.
create or replace function private.hardware_request_received()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_label text;
  v_name text;
  v_targets uuid[];
begin
  if new.status <> 'recibido' or old.status = 'recibido' or new.variant_id is null then return null; end if;
  select string_agg(distinct 'Orden ' || o.number || ' · ' || p.name, ', ') into v_label
    from public.production_order_hardware h
    join public.production_orders o on o.id = h.order_id
    join public.projects p on p.id = o.project_id
   where h.variant_id = new.variant_id and h.source = 'inventario' and h.reserved_qty < h.quantity
     and o.status in ('aprobada', 'pedida', 'en_taller');
  if v_label is null then return null; end if;
  select i.name || coalesce(' · ' || nullif(btrim(vv.label), ''), '') into v_name
    from public.inventory_variants vv join public.inventory_items i on i.id = vv.item_id where vv.id = new.variant_id;
  select array_agg(pr.id) into v_targets from public.profiles pr where 'almacen' = any (pr.modules);
  if v_targets is not null then
    insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids)
    values ('herrajes_por_apartar', 'herrajes_por_apartar', 'almacen', 'Llegaron herrajes para apartar',
            coalesce(v_name, new.description) || ' · ' || v_label, '/almacen/guardado#apartar', v_targets);
  end if;
  return null;
end; $$;
drop trigger if exists purchase_requests_hardware_received on public.purchase_requests;
create trigger purchase_requests_hardware_received after update of status on public.purchase_requests
  for each row execute function private.hardware_request_received();

-- 8. Lo que Almacén tiene que apartar (con la compra que viene en camino, si hay).
create or replace function public.hardware_to_reserve()
returns table (line_id uuid, order_id uuid, order_number integer, project_id uuid, project_name text, name text, unit text,
               quantity numeric, reserved_qty numeric, stock numeric, request_status text, approved_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select h.id, o.id, o.number, o.project_id, p.name,
         i.name || coalesce(' · ' || nullif(btrim(v.label), ''), ''), i.unit,
         h.quantity, h.reserved_qty, v.stock_qty,
         (select r.status from public.purchase_requests r
           where r.variant_id = h.variant_id and r.status in ('pendiente', 'pedido')
           order by (r.status = 'pedido') desc limit 1),
         o.status_since
    from public.production_order_hardware h
    join public.production_orders o on o.id = h.order_id
    join public.projects p on p.id = o.project_id
    join public.inventory_variants v on v.id = h.variant_id
    join public.inventory_items i on i.id = v.item_id
   where h.source = 'inventario' and h.reserved_qty < h.quantity
     and o.status in ('aprobada', 'pedida', 'en_taller')
     and private.has_module('almacen')
   order by o.status_since, o.number, i.name
$$;
revoke all on function public.hardware_to_reserve() from public, anon;
grant execute on function public.hardware_to_reserve() to authenticated;

-- 9. En la orden: cómo va cada herraje (apartado y dónde; o su compra).
create or replace function public.order_hardware_status(p_order uuid)
returns table (line_id uuid, reserved_qty numeric, locations text, request_status text, stored_qty numeric)
language sql stable security definer set search_path = ''
as $$
  select h.id, h.reserved_qty,
         (select string_agg(distinct s.location, ', ') from public.project_stored_items s
           where (s.hardware_line_id = h.id or (r.order_line_id is not null and s.purchase_line_id = r.order_line_id)) and s.location is not null),
         case when h.source = 'especial' then r.status
              else (select rr.status from public.purchase_requests rr
                     where rr.variant_id = h.variant_id and rr.status in ('pendiente', 'pedido')
                     order by (rr.status = 'pedido') desc limit 1) end,
         (select coalesce(sum(s.qty), 0) from public.project_stored_items s where r.order_line_id is not null and s.purchase_line_id = r.order_line_id)
    from public.production_order_hardware h
    left join public.purchase_requests r on r.id = h.request_id
   where h.order_id = p_order
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('almacen'))
$$;
revoke all on function public.order_hardware_status(uuid) from public, anon;
grant execute on function public.order_hardware_status(uuid) to authenticated;
