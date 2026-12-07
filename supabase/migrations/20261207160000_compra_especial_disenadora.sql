-- Las solicitudes de compra especial que nacen al aprobar una orden de producción salen pedidas por la diseñadora que
-- creó la orden, no por quien la aprobó (Carlos, 7 dic: salían a nombre de Breiner). El sello de autor de las
-- solicitudes ponía siempre al usuario conectado; ahora respeta el autor cuando la app lo pide (app.keep_author).
-- De paso, el motivo lleva el código de la orden (OP-001) en vez de «Orden 1».

create or replace function private.inventory_stamp_author()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is null and new.created_by_name is not null then return new; end if;
  -- Lo crea la base a nombre de otra persona (ej. la diseñadora de la orden aprobada): se respeta.
  if new.created_by is null or coalesce(current_setting('app.keep_author', true), '') <> 'on' then
    new.created_by := coalesce((select auth.uid()), new.created_by);
  end if;
  new.created_by_name := (select coalesce(nullif(p.full_name, ''), p.email) from public.profiles p where p.id = new.created_by);
  return new;
end; $$;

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
  v_label := new.code || ' · ' || coalesce(v_project, '');

  perform set_config('app.keep_author', 'on', true);
  for h in select * from public.production_order_hardware where order_id = new.id and source = 'especial' and request_id is null loop
    insert into public.purchase_requests (description, qty, unit, project_id, reason, for_project, created_by, supplier_id)
    values (h.description, h.quantity, h.unit, new.project_id,
            left(v_label || coalesce(' · ' || nullif(btrim(h.notes), ''), ''), 500), true, new.created_by, h.supplier_id)
    returning id into v_req;
    update public.production_order_hardware set request_id = v_req where id = h.id;
  end loop;
  perform set_config('app.keep_author', 'off', true);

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

-- Las que ya se crearon a nombre de quien aprobó: pasan a la diseñadora de la orden, con el código en el motivo.
update public.purchase_requests r
   set created_by = o.created_by,
       created_by_name = (select coalesce(nullif(p.full_name, ''), p.email) from public.profiles p where p.id = o.created_by),
       reason = regexp_replace(r.reason, '^Orden ' || o.number || ' · ', o.code || ' · ')
  from public.production_order_hardware h
  join public.production_orders o on o.id = h.order_id
 where h.request_id = r.id and o.created_by is not null
   and (r.created_by is distinct from o.created_by or r.reason like 'Orden %');
