-- Orden de producción → Herrajes de compra especial: llevan su proveedor, y
-- la solicitud de compra que se crea al aprobar la orden nace con él (Carlos, 4 dic).
alter table public.production_order_hardware
  add column if not exists supplier_id uuid references public.suppliers(id) on delete set null;
create index if not exists production_order_hardware_supplier_id_idx on public.production_order_hardware (supplier_id);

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
    insert into public.purchase_requests (description, qty, unit, project_id, reason, for_project, created_by, supplier_id)
    values (h.description, h.quantity, h.unit, new.project_id,
            left(v_label || coalesce(' · ' || nullif(btrim(h.notes), ''), ''), 500), true, new.created_by, h.supplier_id)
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
