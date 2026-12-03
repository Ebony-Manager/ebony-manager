-- Herrajes de la orden de producción, conectados con Almacén:
--  · La diseñadora escoge del inventario (artículo y su variante, sin ver costo) o pide una compra especial.
--  · Al aprobar la orden: lo especial se vuelve solo una solicitud de compra para el proyecto (al recibirla cae en
--    Apartados, como ya pasa hoy); lo del inventario queda «por apartar» y a Almacén le llega el aviso.
--  · Almacén aparta: se descuenta del inventario (con su costo) y queda en los Apartados del proyecto con su
--    ubicación (gaveta…). Si no alcanza, aparta lo que hay y lo que falta se pide; cuando llega al inventario se
--    completa el apartado desde la misma lista.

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

-- 5. Apartar (Almacén): descuenta del inventario, deja el apartado con su ubicación y su costo; si se pide,
--    lo que falta va a una solicitud de compra al inventario general: puede pedirse más (para reponer); al llegar
--    entra al inventario y el apartado se completa desde la misma lista.
create or replace function public.reserve_order_hardware(p_line uuid, p_qty numeric, p_location text, p_request_qty numeric default 0)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  h record;
  o record;
  v record;
  v_left numeric;
  v_item uuid;
  v_name text;
begin
  if not private.has_module('almacen') then raise exception 'Sin permiso de Almacén.'; end if;
  select * into h from public.production_order_hardware where id = p_line for update;
  if not found or h.source <> 'inventario' or h.variant_id is null then raise exception 'Ese herraje no es del inventario.'; end if;
  select * into o from public.production_orders where id = h.order_id;
  if o.status not in ('aprobada', 'pedida', 'en_taller') then raise exception 'La orden todavía no está aprobada.'; end if;
  v_left := h.quantity - h.reserved_qty;
  if v_left <= 0 then raise exception 'Ese herraje ya está apartado completo.'; end if;
  if p_qty is null or p_qty < 0 or p_qty > v_left then raise exception 'Se pueden apartar hasta %.', trim_scale(v_left); end if;

  select vv.stock_qty, i.name || coalesce(' · ' || nullif(btrim(vv.label), ''), '') as name, i.unit, i.allows_decimals, c.unit_cost_cents
    into v
    from public.inventory_variants vv join public.inventory_items i on i.id = vv.item_id
    left join public.inventory_costs c on c.variant_id = vv.id
   where vv.id = h.variant_id;
  if p_qty > v.stock_qty then raise exception 'En el inventario solo hay %.', trim_scale(v.stock_qty); end if;
  if not v.allows_decimals and p_qty <> trunc(p_qty) then raise exception 'Ese producto no se aparta en fracciones.'; end if;

  if p_qty > 0 then
    insert into public.project_stored_items (project_id, description, qty, unit, origin, location, notes, hardware_line_id)
    values (o.project_id, v.name, p_qty, v.unit, 'inventario', nullif(btrim(p_location), ''), 'Orden ' || o.number, h.id)
    returning id into v_item;
    insert into public.inventory_movements (variant_id, kind, qty, stored_item_id) values (h.variant_id, 'salida', -p_qty, v_item);
    if v.unit_cost_cents is not null then
      insert into public.project_stored_item_costs (item_id, total_cents) values (v_item, round(p_qty * v.unit_cost_cents));
    end if;
    update public.production_order_hardware set reserved_qty = reserved_qty + p_qty where id = h.id;
  end if;

  -- Lo que falta: una solicitud de compra al inventario (si no hay ya una abierta para esta línea). Puede ser más
  -- de lo que falta: lo demás repone el inventario.
  if coalesce(p_request_qty, 0) > 0 and v_left - p_qty > 0
     and not exists (select 1 from public.purchase_requests r where r.id = h.request_id and r.status in ('pendiente', 'pedido')) then
    if p_request_qty < v_left - p_qty then raise exception 'Hay que pedir al menos %.', trim_scale(v_left - p_qty); end if;
    insert into public.purchase_requests (variant_id, description, qty, unit, reason, created_by)
    values (h.variant_id, v.name, p_request_qty, v.unit,
            'Orden ' || o.number || ': faltan ' || trim_scale(v_left - p_qty) || ' para apartar'
              || case when p_request_qty > v_left - p_qty then '; el resto, para inventario' else '' end, auth.uid())
    returning id into v_item;
    update public.production_order_hardware set request_id = v_item where id = h.id;
  end if;
  return v_item;
end; $$;
revoke all on function public.reserve_order_hardware(uuid, numeric, text, numeric) from public, anon;
grant execute on function public.reserve_order_hardware(uuid, numeric, text, numeric) to authenticated;

-- Cuando llega lo que faltaba (entra al inventario), aviso a Almacén para completar el apartado.
create or replace function private.hardware_request_received()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_label text;
  v_targets uuid[];
begin
  if new.status <> 'recibido' or old.status = 'recibido' then return null; end if;
  select string_agg(distinct 'Orden ' || o.number || ' · ' || p.name, ', ') into v_label
    from public.production_order_hardware h
    join public.production_orders o on o.id = h.order_id
    join public.projects p on p.id = o.project_id
   where h.request_id = new.id and h.source = 'inventario' and h.reserved_qty < h.quantity;
  if v_label is null then return null; end if;
  select array_agg(pr.id) into v_targets from public.profiles pr where 'almacen' = any (pr.modules);
  if v_targets is not null then
    insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids)
    values ('herrajes_por_apartar', 'herrajes_por_apartar', 'almacen', 'Llegaron herrajes para apartar',
            new.description || ' · ' || v_label, '/almacen/guardado#apartar', v_targets);
  end if;
  return null;
end; $$;
drop trigger if exists purchase_requests_hardware_received on public.purchase_requests;
create trigger purchase_requests_hardware_received after update of status on public.purchase_requests
  for each row execute function private.hardware_request_received();

-- 6. Lo que Almacén tiene que apartar: herrajes del inventario de órdenes aprobadas que todavía no están completos.
create or replace function public.hardware_to_reserve()
returns table (line_id uuid, order_id uuid, order_number integer, project_id uuid, project_name text, name text, unit text,
               quantity numeric, reserved_qty numeric, stock numeric, request_status text, approved_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select h.id, o.id, o.number, o.project_id, p.name,
         i.name || coalesce(' · ' || nullif(btrim(v.label), ''), ''), i.unit,
         h.quantity, h.reserved_qty, v.stock_qty, r.status, o.status_since
    from public.production_order_hardware h
    join public.production_orders o on o.id = h.order_id
    join public.projects p on p.id = o.project_id
    join public.inventory_variants v on v.id = h.variant_id
    join public.inventory_items i on i.id = v.item_id
    left join public.purchase_requests r on r.id = h.request_id
   where h.source = 'inventario' and h.reserved_qty < h.quantity
     and o.status in ('aprobada', 'pedida', 'en_taller')
     and private.has_module('almacen')
   order by o.status_since, o.number, i.name
$$;
revoke all on function public.hardware_to_reserve() from public, anon;
grant execute on function public.hardware_to_reserve() to authenticated;

-- 7. En la orden: cómo va cada herraje (apartado y dónde; o su solicitud de compra).
create or replace function public.order_hardware_status(p_order uuid)
returns table (line_id uuid, reserved_qty numeric, locations text, request_status text, stored_qty numeric)
language sql stable security definer set search_path = ''
as $$
  select h.id, h.reserved_qty,
         (select string_agg(distinct s.location, ', ') from public.project_stored_items s
           where (s.hardware_line_id = h.id or (r.order_line_id is not null and s.purchase_line_id = r.order_line_id)) and s.location is not null),
         r.status,
         (select coalesce(sum(s.qty), 0) from public.project_stored_items s where r.order_line_id is not null and s.purchase_line_id = r.order_line_id)
    from public.production_order_hardware h
    left join public.purchase_requests r on r.id = h.request_id
   where h.order_id = p_order
     and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas') or private.has_module('almacen'))
$$;
revoke all on function public.order_hardware_status(uuid) from public, anon;
grant execute on function public.order_hardware_status(uuid) to authenticated;
