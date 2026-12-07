-- La orden de producción se nombra solo por su código único (OP-001), no por su número dentro del proyecto
-- («Orden 1»), que queda solo por dentro (Carlos, 7 dic). Avisos y listas de Almacén y Reservas pasan al código.

-- Avisos: «Proyecto · OP-001» en vez de «Proyecto · Orden 1».
create or replace function private.production_order_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_project text;
  v_title text;
  v_href text := '/diseno/orden/' || new.id;
  v_targets uuid[];
begin
  if tg_op = 'INSERT' then
    insert into public.production_order_events (order_id, kind, to_status) values (new.id, 'creada', new.status);
    return null;
  end if;
  if new.status is distinct from old.status then
    insert into public.production_order_events (order_id, kind, from_status, to_status, detail)
    values (new.id, 'estado', old.status, new.status, case when new.status = 'por_corregir' then new.review_note end);

    select coalesce(nullif(btrim(p.full_name), ''), p.email) into v_actor_name from public.profiles p where p.id = v_actor;
    select name into v_project from public.projects where id = new.project_id;
    v_title := v_project || ' · ' || new.code;

    if new.status = 'en_revision' then
      select array_agg(p.id) into v_targets from public.profiles p
       where (p.role = 'admin' or 'diseno_aprobar' = any (p.modules)) and p.id is distinct from v_actor;
      if v_targets is not null then
        insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
        values ('orden_por_revisar', 'orden_por_revisar', 'diseno',
                case when old.status = 'por_corregir' then 'Orden de producción corregida' else 'Nueva orden de producción' end,
                v_title, v_href, v_actor, v_actor_name, v_targets);
      end if;
    elsif new.status in ('aprobada', 'por_corregir') and old.status = 'en_revision' then
      select array_agg(distinct p.id) into v_targets from public.profiles p
       where (p.role = 'admin' or 'diseno_aprobar' = any (p.modules) or p.id = new.created_by)
         and p.id is distinct from v_actor;
      if v_targets is not null then
        insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
        values ('orden_revisada', 'orden_revisada', 'diseno',
                case when new.status = 'aprobada' then 'Orden de producción aprobada' else 'Corrección en orden de producción' end,
                case when new.status = 'aprobada' then v_title || '. Ponle la fecha de entrega a cada proveedor.'
                     else v_title || ': ' || new.review_note end,
                v_href, v_actor, v_actor_name, v_targets);
      end if;
    end if;
  end if;
  return null;
end; $$;

-- Almacén → Guardado (herrajes por apartar): con el código. También las órdenes ya recibidas en el taller.
drop function if exists public.hardware_to_reserve();
create function public.hardware_to_reserve()
returns table (line_id uuid, order_id uuid, order_number integer, order_code text, project_id uuid, project_name text, name text, unit text,
               quantity numeric, reserved_qty numeric, stock numeric, request_status text, approved_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select h.id, o.id, o.number, o.code, o.project_id, p.name,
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
     and o.status in ('aprobada', 'pedida', 'recibida', 'en_taller')
     and private.has_module('almacen')
   order by o.status_since, o.number, i.name
$$;
revoke all on function public.hardware_to_reserve() from public, anon;
grant execute on function public.hardware_to_reserve() to authenticated;

-- Diseño → Reservas: en qué orden se usó cada reserva, con el código.
drop function if exists public.material_reserve_use_list();
create function public.material_reserve_use_list()
returns table (line_id uuid, order_id uuid, order_number integer, order_code text, project_name text, quantity numeric)
language sql stable security definer set search_path = ''
as $$
  select u.line_id, o.id, o.number, o.code, p.name, u.quantity
    from public.production_order_reserve_uses u
    join public.production_orders o on o.id = u.order_id
    join public.projects p on p.id = o.project_id
   where private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas')
$$;
revoke all on function public.material_reserve_use_list() from public, anon;
grant execute on function public.material_reserve_use_list() to authenticated;
