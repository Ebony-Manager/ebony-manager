-- Los apartados de inventario muestran siempre la foto del producto, sin copiarla.
-- Los demás conservan su foto propia. No cambian permisos, cantidades ni costos.
create or replace function public.project_stored_items_list(p_project uuid default null)
returns table (
  id uuid, project_id uuid, project_name text, project_item_id uuid, project_item_name text,
  description text, qty numeric, unit text, origin text, supplier_id uuid, supplier_name text,
  location text, photo_path text, notes text, received_on date, received_by_name text,
  status text, delivered_on date, delivered_to_name text, delivered_by_name text, delivery_notes text,
  total_cents bigint, created_at timestamptz, attachment_path text, attachment_name text
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.project_id, p.name, s.project_item_id, nullif(concat_ws(' · ', nullif(btrim(pi.area), ''), pi.name), ''),
         s.description, s.qty, s.unit, s.origin, s.supplier_id, sp.name,
         s.location, case when s.origin = 'inventario' then ii.photo_path else s.photo_path end, s.notes, s.received_on, s.received_by_name,
         s.status, s.delivered_on, s.delivered_to_name, s.delivered_by_name, s.delivery_notes,
         case when private.can_stored_costs() then coalesce(c.total_cents, lc.total_cents) end,
         s.created_at, s.attachment_path, s.attachment_name
    from public.project_stored_items s
    join public.projects p on p.id = s.project_id
    left join public.production_order_hardware h on h.id = s.hardware_line_id
    left join public.inventory_variants iv on iv.id = h.variant_id
    left join public.inventory_items ii on ii.id = iv.item_id
    left join public.project_items pi on pi.id = s.project_item_id
    left join public.suppliers sp on sp.id = s.supplier_id
    left join public.project_stored_item_costs c on c.item_id = s.id
    left join public.purchase_order_line_costs lc on lc.line_id = s.purchase_line_id
   where private.can_stored_items() and (p_project is null or s.project_id = p_project)
   order by s.status, s.received_on desc, s.created_at desc
$$;
revoke all on function public.project_stored_items_list(uuid) from public, anon;
grant execute on function public.project_stored_items_list(uuid) to authenticated;
