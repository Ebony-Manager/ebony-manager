-- Ajustes de inventario por aprobar: quien tiene Almacén sin «Ajustes de inventario» (la almacenista) los pide; la
-- existencia NO cambia hasta que alguien con ese permiso lo aprueba. Todo pasa por las dos funciones de abajo.
-- Las líneas se guardan como diferencia (también las de conteo), para no borrar lo que se movió mientras esperaba.
create table public.inventory_adjustment_requests (
  id               uuid        primary key default gen_random_uuid(),
  reason           text        not null check (reason in ('inicial', 'conteo', 'dano', 'perdida', 'correccion')),
  notes            text        not null check (btrim(notes) <> ''),
  lines            jsonb       not null,
  status           text        not null default 'pendiente' check (status in ('pendiente', 'aprobado', 'rechazado')),
  created_by       uuid        references public.profiles (id) on delete set null,
  created_by_name  text,
  created_at       timestamptz not null default now(),
  reviewed_by      uuid        references public.profiles (id) on delete set null,
  reviewed_at      timestamptz,
  review_note      text,
  adjustment_id    uuid        references public.inventory_adjustments (id) on delete set null
);
alter table public.inventory_adjustment_requests enable row level security;
create policy inventory_adjustment_requests_read on public.inventory_adjustment_requests for select to authenticated
  using (private.has_module('almacen'));
revoke all on public.inventory_adjustment_requests from anon, authenticated;
grant select on public.inventory_adjustment_requests to authenticated;

create trigger inventory_adjustment_requests_author before insert on public.inventory_adjustment_requests
  for each row execute function private.inventory_stamp_author();

insert into public.notification_types (key, module, title, description, default_push, active, sort_order, email) values
  ('ajuste_por_aprobar', 'almacen_ajustes', 'Ajuste de inventario por aprobar', 'Almacén pidió un ajuste: la existencia no cambia hasta que lo apruebes.', true, true, 81, true),
  ('ajuste_revisado', 'almacen', 'Tu ajuste de inventario', 'El ajuste que pediste fue aprobado o rechazado.', true, true, 82, false);

create function public.request_inventory_adjustment(p_reason text, p_notes text, p_counted boolean, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_line jsonb;
  v_qty numeric;
  v_stock numeric;
  v_lines jsonb := '[]';
  v_body text;
  v_targets uuid[];
begin
  if not private.has_module('almacen') then raise exception 'Sin permiso de Almacén.'; end if;
  if nullif(btrim(p_notes), '') is null then raise exception 'Escribe por qué hace falta el ajuste.'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'El ajuste no tiene productos.'; end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_line ->> 'qty')::numeric;
    if v_qty is null then continue; end if;
    select stock_qty into v_stock from public.inventory_variants where id = (v_line ->> 'variant_id')::uuid;
    if not found then raise exception 'Producto no encontrado.'; end if;
    if p_counted then
      if v_qty < 0 then raise exception 'Lo contado no puede ser negativo.'; end if;
      v_qty := v_qty - v_stock;
    end if;
    if v_qty <> 0 then
      v_lines := v_lines || jsonb_build_object('variant_id', v_line ->> 'variant_id', 'qty', v_qty);
    end if;
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'El ajuste no cambia ninguna existencia.'; end if;

  insert into public.inventory_adjustment_requests (reason, notes, lines) values (p_reason, btrim(p_notes), v_lines) returning id into v_id;

  select string_agg(case when (l ->> 'qty')::numeric > 0 then '+' else '' end || trim_scale((l ->> 'qty')::numeric) || ' '
                    || btrim(i.name || ' ' || coalesce(v.label, '')), ', ') into v_body
    from jsonb_array_elements(v_lines) l
    join public.inventory_variants v on v.id = (l ->> 'variant_id')::uuid
    join public.inventory_items i on i.id = v.item_id;
  select array_agg(p.id) into v_targets from public.profiles p
   where (p.role = 'admin' or 'almacen_ajustes' = any (p.modules)) and p.id is distinct from auth.uid();
  if v_targets is not null then
    insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
    select 'ajuste_por_aprobar', 'ajuste_por_aprobar', 'almacen', 'Ajuste de inventario por aprobar',
           left(v_body, 300) || '. ' || r.notes, '/almacen', r.created_by, r.created_by_name, v_targets
      from public.inventory_adjustment_requests r where r.id = v_id;
  end if;
  return v_id;
end; $$;

create function public.review_inventory_adjustment(p_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.inventory_adjustment_requests;
  v_adj uuid;
begin
  if not private.has_module('almacen_ajustes') then raise exception 'Sin permiso de Ajustes de inventario.'; end if;
  select * into r from public.inventory_adjustment_requests where id = p_id for update;
  if not found then raise exception 'Ese ajuste ya no existe.'; end if;
  if r.status <> 'pendiente' then raise exception 'Ese ajuste ya fue revisado.'; end if;
  if p_approve is not true and nullif(btrim(p_note), '') is null then raise exception 'Escribe por qué se rechaza.'; end if;

  if p_approve then
    v_adj := public.register_inventory_adjustment(r.reason, r.notes || coalesce(' · Lo pidió ' || r.created_by_name, ''), false, r.lines);
  end if;
  update public.inventory_adjustment_requests
     set status = case when p_approve then 'aprobado' else 'rechazado' end,
         reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(btrim(p_note), ''), adjustment_id = v_adj
   where id = p_id;

  if r.created_by is not null and r.created_by is distinct from auth.uid() then
    insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
    values ('ajuste_revisado', 'ajuste_revisado', 'almacen',
            case when p_approve then 'Ajuste de inventario aprobado' else 'Ajuste de inventario rechazado' end,
            case when p_approve then r.notes else btrim(p_note) end, '/almacen/movimientos?tipo=ajuste', auth.uid(),
            (select coalesce(nullif(btrim(p.full_name), ''), p.email) from public.profiles p where p.id = auth.uid()), array[r.created_by]);
  end if;
end; $$;

revoke all on function public.request_inventory_adjustment(text, text, boolean, jsonb) from public, anon;
revoke all on function public.review_inventory_adjustment(uuid, boolean, text) from public, anon;
grant execute on function public.request_inventory_adjustment(text, text, boolean, jsonb) to authenticated;
grant execute on function public.review_inventory_adjustment(uuid, boolean, text) to authenticated;
