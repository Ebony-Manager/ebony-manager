-- Orden de producción · bloque 2: proveedores y aprobación.
--  1. Permiso nuevo `diseno_aprobar` (dentro de Diseño): aprueba o devuelve órdenes. Hoy: Carlos y Breiner.
--  2. Proveedores de la orden: del Directorio, qué provee, monto de su cotización y su archivo (obligatorios para
--     enviar). Después de aprobada, la fecha de entrega al taller de cada uno; con todas puestas la orden pasa a «Pedida».
--  3. Solo quien tiene el permiso pasa una orden a «Aprobada» o «Por corregir» (con nota). Avisos: al enviarla, a los
--     que aprueban; al aprobarla o devolverla, a quien la creó.

-- 1. El permiso.
alter table public.allowed_emails drop constraint if exists allowed_emails_modules_check;
alter table public.allowed_emails add constraint allowed_emails_modules_check
  check (modules <@ array['cotizacion', 'costos', 'proyectos', 'planilla', 'asistencia', 'contratistas', 'documentos',
                          'almacen', 'almacen_compras', 'almacen_costos', 'almacen_ajustes', 'almacen_herramientas', 'directorio',
                          'accesos', 'form_autorizaciones', 'form_registro', 'inspecciones', 'diseno', 'diseno_aprobar', 'taller']::text[]);

-- (el perfil se pone al día solo: trigger allowed_emails_sync_profile). Desde el editor de SQL no hay usuario
-- conectado, y la protección de perfiles no deja cambiar permisos: se apaga solo para este cambio.
alter table public.profiles disable trigger profiles_protect_privileged_columns;
update public.allowed_emails set modules = array_append(modules, 'diseno_aprobar')
 where lower(email) in ('b.zaratex@gmail.com', 'chafeitz@gmail.com') and not ('diseno_aprobar' = any (modules));
alter table public.profiles enable trigger profiles_protect_privileged_columns;

-- 2. Proveedores de la orden.
create table if not exists public.production_order_suppliers (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.production_orders(id) on delete cascade,
  supplier_id    uuid not null references public.suppliers(id),
  supplies       text not null check (supplies in ('corte_canteo', 'herrajes', 'vidrio', 'otro')),
  supplies_note  text,
  amount_cents   integer not null check (amount_cents >= 0),
  delivery_date  date,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);
create index if not exists production_order_suppliers_order_idx on public.production_order_suppliers (order_id);
alter table public.production_order_suppliers enable row level security;
drop policy if exists production_order_suppliers_access on public.production_order_suppliers;
create policy production_order_suppliers_access on public.production_order_suppliers for all to authenticated
  using (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))
  with check (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));
grant select, insert, update, delete on public.production_order_suppliers to authenticated;

-- La cotización de cada proveedor es un archivo de la orden ligado a su fila.
alter table public.production_order_files add column if not exists supplier_row_id uuid
  references public.production_order_suppliers(id) on delete cascade;
alter table public.production_order_files drop constraint if exists production_order_files_kind_check;
alter table public.production_order_files add constraint production_order_files_kind_check
  check (kind in ('hoja_ruta', 'despiece', 'optimizacion', 'cotizacion_proveedor'));

-- Los proveedores para escoger (el Directorio), sin pedir el permiso del Directorio.
create or replace function public.production_supplier_options()
returns table (id uuid, name text, kind text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.name, s.kind from public.suppliers s
   where s.active and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))
   order by s.name
$$;
revoke all on function public.production_supplier_options() from public, anon;
grant execute on function public.production_supplier_options() to authenticated;

-- Con todas las fechas de entrega puestas, la orden aprobada pasa sola a «Pedida» (y vuelve si se borra una).
create or replace function private.production_supplier_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_order uuid := coalesce(new.order_id, old.order_id);
  v_status text;
  v_all boolean;
begin
  select status into v_status from public.production_orders where id = v_order;
  select count(*) > 0 and bool_and(delivery_date is not null) into v_all
    from public.production_order_suppliers where order_id = v_order;
  if v_status = 'aprobada' and v_all then
    update public.production_orders set status = 'pedida' where id = v_order;
  elsif v_status = 'pedida' and not coalesce(v_all, false) then
    update public.production_orders set status = 'aprobada' where id = v_order;
  end if;
  return null;
end; $$;
drop trigger if exists production_order_suppliers_after on public.production_order_suppliers;
create trigger production_order_suppliers_after after insert or update of delivery_date or delete on public.production_order_suppliers
  for each row execute function private.production_supplier_after();

alter table public.production_orders add column if not exists reviewed_by uuid;
alter table public.production_orders add column if not exists reviewed_at timestamptz;

-- 3. Solo quien aprueba pasa la orden a «Aprobada» o «Por corregir» (desde «En revisión»); devolverla pide nota.
create or replace function private.production_order_before()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext(new.project_id::text));
    select coalesce(max(number), 0) + 1 into new.number from public.production_orders where project_id = new.project_id;
  elsif new.status is distinct from old.status then
    if new.status in ('aprobada', 'por_corregir') and old.status = 'en_revision' then
      if not private.has_module('diseno_aprobar') then
        raise exception 'Solo quien aprueba órdenes de producción puede aprobarla o devolverla.';
      end if;
      if new.status = 'por_corregir' and nullif(btrim(new.review_note), '') is null then
        raise exception 'Escribe qué hay que corregir.';
      end if;
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
    new.status_since := now();
    if new.status = 'en_revision' then new.sent_at := now(); end if;
  end if;
  return new;
end; $$;

-- Avisos.
insert into public.notification_types (key, module, title, description, default_push, sort_order) values
  ('orden_por_revisar', 'diseno', 'Orden de producción por revisar', 'Una diseñadora envió una orden de producción para aprobar.', true, 170),
  ('orden_revisada', 'diseno', 'Orden de producción revisada', 'Tu orden de producción fue aprobada o devuelta para corregir.', true, 175)
on conflict (key) do update set module = excluded.module, title = excluded.title,
  description = excluded.description, default_push = excluded.default_push, sort_order = excluded.sort_order;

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
    v_title := v_project || ' · Orden ' || new.number;

    if new.status = 'en_revision' then
      select array_agg(p.id) into v_targets from public.profiles p
       where 'diseno_aprobar' = any (p.modules) and p.id is distinct from v_actor;
      if v_targets is not null then
        insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
        values ('orden_por_revisar', 'orden_por_revisar', 'diseno', 'Orden de producción por revisar', v_title, v_href, v_actor, v_actor_name, v_targets);
      end if;
    elsif new.status in ('aprobada', 'por_corregir') and old.status = 'en_revision'
          and new.created_by is not null and new.created_by is distinct from v_actor then
      insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
      values ('orden_revisada', 'orden_revisada', 'diseno',
              case when new.status = 'aprobada' then 'Orden de producción aprobada' else 'Orden de producción por corregir' end,
              case when new.status = 'aprobada' then v_title || '. Ponle la fecha de entrega a cada proveedor.'
                   else v_title || ': ' || new.review_note end,
              v_href, v_actor, v_actor_name, array[new.created_by]);
    end if;
  end if;
  return null;
end; $$;
