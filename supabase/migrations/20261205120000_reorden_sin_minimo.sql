-- Arreglo (5 dic): una variante SIN mínimo (min_qty vacío) creaba una solicitud automática de 1 unidad en cada
-- salida. `v.min_qty > 0` con el mínimo vacío da NULL, y `if not v_needed` con NULL no corta. Ahora el mínimo
-- vacío cuenta como 0 y «hace falta» nunca queda en NULL. Además se cancelan las automáticas que no hacían falta.
create or replace function private.inventory_sync_reorder(p_variant uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.inventory_variants;
  v_item public.inventory_items;
  v_req public.purchase_requests;
  v_owed numeric;
  v_open numeric := 0;
  v_free numeric;
  v_min numeric;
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

  v_owed := coalesce(private.hardware_owed(v.id), 0);
  if v_owed > 0 then
    select coalesce(sum(r.qty), 0) into v_open from public.purchase_requests r
     where r.variant_id = v.id and r.status in ('pendiente', 'pedido') and r.id is distinct from v_req.id;
  end if;
  v_min := coalesce(v.min_qty, 0);
  v_free := greatest(coalesce(v.stock_qty, 0), 0) + v_open - v_owed;
  v_target := case when v_min > 0 then coalesce(v.reorder_qty, v_min * 2) else 0 end;
  v_needed := coalesce(v.active, false) and coalesce(v_item.active, false) and ((v_min > 0 and v_free <= v_min) or v_free < 0);
  v_reason := case when v_owed > 0 then 'Para órdenes de producción' || case when v_min > 0 then ' y mínimo' else '' end else 'Llegó al mínimo' end;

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
  if v_owed = 0 and exists (select 1 from public.purchase_requests r where r.variant_id = v.id and r.status in ('pendiente', 'pedido')) then return; end if;
  insert into public.purchase_requests (variant_id, qty, unit, reason, auto, created_by, created_by_name)
  values (v.id, v_qty, v_item.unit, v_reason, true, null, 'Automática');
end;
$$;

-- Las automáticas pendientes que no hacían falta se cancelan solas al volver a revisarlas.
do $$
declare r record;
begin
  for r in select distinct variant_id from public.purchase_requests where auto and status = 'pendiente' and variant_id is not null loop
    perform private.inventory_sync_reorder(r.variant_id);
  end loop;
end $$;
