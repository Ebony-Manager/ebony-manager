-- Ajuste de inventario fallaba con «duplicate key … app_notifications_dedupe_idx» (Carlos, 10 dic): si un producto ya
-- había avisado hoy que bajó del mínimo (o se agotó), subía y volvía a bajar el mismo día, el segundo aviso chocaba con
-- el primero y tumbaba el ajuste entero. Ahora el aviso repetido del día simplemente no se crea.
create or replace function private.notify_stock_threshold()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text; v_type text;
begin
  if new.stock_qty >= old.stock_qty then return null; end if;
  if new.stock_qty <= 0 and old.stock_qty > 0 then v_type := 'warehouse_out_stock';
  elsif new.min_qty is not null and new.stock_qty <= new.min_qty and old.stock_qty > new.min_qty then v_type := 'warehouse_low_stock';
  else return null; end if;
  select concat_ws(' · ', i.name, nullif(new.label, '')) into v_name from public.inventory_items i where i.id = new.item_id;
  insert into public.app_notifications (kind, type_key, title, body, href, dedupe_key)
  values (v_type, v_type, case when v_type = 'warehouse_out_stock' then 'Producto agotado' else 'Producto bajo mínimo' end,
          concat(v_name, ' · Hay ', new.stock_qty), '/almacen', concat(v_type, ':', new.id, ':', current_date))
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return null;
end; $$;
