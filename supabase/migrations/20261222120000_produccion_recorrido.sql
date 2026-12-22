-- Producción, primer paso del recorrido en el taller (Carlos, 21-22 dic):
--   Recibida · por armar → En armado (con quién arma) → En pintura (si algún ítem lleva) → En embalaje → En instalación
--   → Instalada. La orden avanza entera. Héctor solo recibe; de ahí en adelante mueve quien tiene «Supervisar producción».
-- Para pasar a pintura o a embalaje se llena la autorización (reemplaza los formularios de Jotform): presentación con
-- fotos de cada ítem al salir de armado, checklist leído, quién aprueba y quién recibe.

-- 1. Etapas nuevas de la orden.
alter table public.production_orders drop constraint if exists production_orders_status_check;
alter table public.production_orders add constraint production_orders_status_check
  check (status in ('borrador', 'en_revision', 'por_corregir', 'aprobada', 'pedida', 'recibida', 'en_taller',
                    'en_armado', 'en_pintura', 'en_embalaje', 'en_instalacion', 'instalada', 'cancelada'));

-- 2. Permiso «Supervisar producción» (dentro de Taller).
alter table public.allowed_emails drop constraint if exists allowed_emails_modules_check;
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.allowed_emails'::regclass
            and contype = 'c' and pg_get_constraintdef(oid) ilike '%almacen_compras%' loop
    execute format('alter table public.allowed_emails drop constraint %I', c);
  end loop;
end $$;
alter table public.allowed_emails add constraint allowed_emails_modules_check check (modules <@ array[
  'cotizacion', 'costos', 'proyectos', 'planilla', 'asistencia', 'contratistas', 'documentos', 'almacen',
  'almacen_compras', 'almacen_costos', 'almacen_ajustes', 'almacen_herramientas', 'directorio', 'accesos',
  'form_autorizaciones', 'form_registro', 'inspecciones', 'diseno', 'diseno_aprobar', 'taller', 'taller_supervisar',
  'caja', 'caja_reponer']::text[]);

-- 3. Quién arma la orden: empleados o contratistas (uno o varios).
create table if not exists public.production_order_assemblers (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.production_orders(id) on delete cascade,
  employee_id    uuid references public.payroll_employees(id) on delete cascade,
  contractor_id  uuid references public.contractors(id) on delete cascade,
  created_at     timestamptz not null default now(),
  check (num_nonnulls(employee_id, contractor_id) = 1),
  unique (order_id, employee_id),
  unique (order_id, contractor_id)
);

-- 4. Autorizaciones a pintura y a embalaje. `items`: por ítem, nombre, piezas, colores y fotos de la presentación, como
-- estaban al autorizar. `checklist`: los puntos leídos, con el texto de ese momento.
create table if not exists public.production_authorizations (
  id                      uuid primary key default gen_random_uuid(),
  order_id                uuid not null references public.production_orders(id) on delete cascade,
  kind                    text not null check (kind in ('pintura', 'embalaje')),
  from_status             text not null check (from_status in ('en_armado', 'en_pintura')),
  items                   jsonb not null default '[]'::jsonb,
  photos                  jsonb not null default '[]'::jsonb,
  checklist               jsonb not null default '[]'::jsonb,
  final_date              date,
  notes                   text,
  approved_by             uuid references public.profiles(id) on delete set null,
  received_employee_id    uuid references public.payroll_employees(id) on delete set null,
  received_contractor_id  uuid references public.contractors(id) on delete set null,
  created_at              timestamptz not null default now()
);
create index if not exists production_authorizations_order_idx on public.production_authorizations (order_id, created_at);

-- Leer: quien ve la orden. Escribir: solo la app (servidor), que revisa el permiso.
alter table public.production_order_assemblers enable row level security;
alter table public.production_authorizations enable row level security;
drop policy if exists production_order_assemblers_read on public.production_order_assemblers;
create policy production_order_assemblers_read on public.production_order_assemblers for select to authenticated
  using (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));
drop policy if exists production_authorizations_read on public.production_authorizations;
create policy production_authorizations_read on public.production_authorizations for select to authenticated
  using (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'));
revoke all on public.production_order_assemblers, public.production_authorizations from anon, authenticated;
grant select on public.production_order_assemblers, public.production_authorizations to authenticated;
grant all on public.production_order_assemblers, public.production_authorizations to service_role;

-- 5. Mover la orden, todo o nada: etapa, armadores y autorización juntos. Con p_from = p_to solo cambia los armadores.
-- La llama el servidor con la llave de servicio (ya revisó permiso y requisitos); p_actor queda en el historial.
create or replace function public.move_production_order(
  p_order uuid, p_from text, p_to text, p_actor uuid, p_assemblers jsonb default null, p_authorization jsonb default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  select status into v_status from public.production_orders where id = p_order for update;
  if v_status is distinct from p_from then raise exception 'La orden ya cambió de etapa. Vuelve a abrirla.'; end if;
  -- El historial y los avisos toman a quien la mueve de auth.uid().
  perform set_config('request.jwt.claims', json_build_object('sub', p_actor, 'role', 'service_role')::text, true);
  if p_assemblers is not null then
    delete from public.production_order_assemblers where order_id = p_order;
    insert into public.production_order_assemblers (order_id, employee_id, contractor_id)
    select p_order, (x->>'employeeId')::uuid, (x->>'contractorId')::uuid from jsonb_array_elements(p_assemblers) x;
  end if;
  if p_authorization is not null then
    insert into public.production_authorizations
      (order_id, kind, from_status, items, photos, checklist, final_date, notes, approved_by, received_employee_id, received_contractor_id)
    values (p_order, p_authorization->>'kind', p_from, p_authorization->'items', p_authorization->'photos', p_authorization->'checklist',
            (p_authorization->>'finalDate')::date, p_authorization->>'notes', p_actor,
            (p_authorization->>'receivedEmployeeId')::uuid, (p_authorization->>'receivedContractorId')::uuid);
  end if;
  if p_to <> p_from then update public.production_orders set status = p_to where id = p_order; end if;
end; $$;
revoke all on function public.move_production_order(uuid, text, text, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.move_production_order(uuid, text, text, uuid, jsonb, jsonb) to service_role;

-- 6. Aviso a la diseñadora cuando su orden avanza a pintura, embalaje o instalación (no al devolverla de etapa).
insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('orden_avanza', 'diseno', 'Tu orden avanza en el taller', 'Una orden de producción tuya pasó a pintura, a embalaje o a instalación.', true, 186, false)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

create or replace function private.production_order_moved_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_project text;
  v_name text;
  v_targets uuid[];
begin
  if (old.status, new.status) not in (('en_armado', 'en_pintura'), ('en_armado', 'en_embalaje'), ('en_pintura', 'en_embalaje'),
                                      ('en_embalaje', 'en_instalacion')) then return null; end if;
  v_targets := array_remove(private.production_order_targets(new.id), auth.uid());
  if coalesce(cardinality(v_targets), 0) = 0 then return null; end if;
  select name into v_project from public.projects where id = new.project_id;
  select coalesce(nullif(btrim(p.full_name), ''), p.email) into v_name from public.profiles p where p.id = auth.uid();
  insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
  values ('orden_avanza', 'orden_avanza', 'diseno',
          case new.status when 'en_pintura' then 'Orden en pintura' when 'en_embalaje' then 'Orden en embalaje' else 'Orden en instalación' end,
          v_project || ' · ' || new.code, '/diseno/orden/' || new.id, auth.uid(), v_name, v_targets);
  return null;
end; $$;
drop trigger if exists production_orders_moved_notice on public.production_orders;
create trigger production_orders_moved_notice after update of status on public.production_orders
  for each row execute function private.production_order_moved_notice();

-- 7. Los herrajes de una orden siguen pendientes mientras no esté instalada: las etapas en un solo lugar. (Además faltaba
-- «recibida» en dos de estas funciones: a una orden ya recibida no se le podían apartar herrajes.)
create or replace function private.order_hardware_live(p_status text)
returns boolean language sql immutable set search_path = '' as $$
  select p_status in ('aprobada', 'pedida', 'recibida', 'en_taller', 'en_armado', 'en_pintura', 'en_embalaje', 'en_instalacion')
$$;
do $$
declare
  f regprocedure;
  d text;
  n text;
begin
  foreach f in array array['private.hardware_owed(uuid)', 'public.reserve_order_hardware(uuid,numeric,text)',
                           'private.hardware_request_received()', 'public.hardware_to_reserve()']::regprocedure[] loop
    d := pg_get_functiondef(f);
    n := replace(d, 'o.status not in (''aprobada'', ''pedida'', ''en_taller'')', 'not private.order_hardware_live(o.status)');
    n := replace(n, 'o.status in (''aprobada'', ''pedida'', ''recibida'', ''en_taller'')', 'private.order_hardware_live(o.status)');
    n := replace(n, 'o.status in (''aprobada'', ''pedida'', ''en_taller'')', 'private.order_hardware_live(o.status)');
    if n not like '%order_hardware_live%' then raise exception 'No se pudo actualizar %', f; end if;
    execute n;
  end loop;
end $$;
