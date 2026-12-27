-- Solicitudes de dinero hechas en la app (Carlos, 28 dic): reemplazan el formulario de JotForm. La persona pide desde
-- Ponchar o desde el enlace /solicitudes (cédula + celular + código al correo de su ficha); aprueba quien tenga el
-- permiso «Aprobar solicitudes de dinero»; al aprobar se registra el préstamo con sus cuotas y Karina marca la entrega.
-- Recorrido de las de la app: requested → approved (por entregar) → delivered, o rejected. Las de JotForm no cambian.

alter table public.money_requests drop constraint if exists money_requests_status_check;
alter table public.money_requests add constraint money_requests_status_check
  check (status in ('pending', 'registered', 'dismissed', 'requested', 'approved', 'delivered', 'rejected'));
alter table public.money_requests
  add column if not exists reason                text,
  add column if not exists installments          integer check (installments is null or installments between 1 and 60),
  add column if not exists decision_note         text,
  add column if not exists decided_at            timestamptz,
  add column if not exists decided_by            uuid references auth.users (id) on delete set null,
  add column if not exists loan_id               uuid,
  add column if not exists approved_cents        integer,
  add column if not exists approved_total_cents  integer,
  add column if not exists approved_installments integer,
  add column if not exists approved_start        date,
  add column if not exists delivered_at          timestamptz,
  add column if not exists delivered_by          uuid references auth.users (id) on delete set null;
-- Una sola en espera por persona, aunque toque dos veces.
create unique index if not exists money_requests_one_open_idx on public.money_requests (person_kind, person_id) where status = 'requested';

-- Leer: también quien aprueba. Cambiar desde el navegador: solo las de JotForm; las de la app las mueve el servidor.
alter policy "money_requests_select_staff_modules" on public.money_requests
  using (private.has_module('planilla') or private.has_module('contratistas') or private.has_module('dinero_aprobar'));
alter policy "money_requests_update_staff_modules" on public.money_requests
  using (source = 'jotform' and (private.has_module('planilla') or private.has_module('contratistas')))
  with check (source = 'jotform' and (private.has_module('planilla') or private.has_module('contratistas')));

-- Códigos del enlace compartido. Solo el servidor (llave de servicio): sin políticas y sin permisos para nadie más.
-- Se guarda también el intento que no coincidió con nadie (persona vacía), para frenar a quien prueba datos.
create table if not exists public.money_request_codes (
  id           uuid primary key default gen_random_uuid(),
  token_hash   text not null unique,
  person_kind  text check (person_kind in ('employee', 'contractor')),
  person_id    uuid,
  code_hash    text not null,
  attempts     integer not null default 0,
  ip_hash      text,
  expires_at   timestamptz not null,
  verified_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists money_request_codes_recent_idx on public.money_request_codes (created_at desc);
alter table public.money_request_codes enable row level security;
revoke all on public.money_request_codes from anon, authenticated;

-- Permiso nuevo.
alter table public.allowed_emails drop constraint if exists allowed_emails_modules_check;
alter table public.allowed_emails add constraint allowed_emails_modules_check check (modules <@ array[
  'cotizacion', 'costos', 'proyectos', 'planilla', 'asistencia', 'contratistas', 'documentos', 'almacen',
  'almacen_compras', 'almacen_costos', 'almacen_ajustes', 'almacen_herramientas', 'directorio', 'accesos',
  'form_autorizaciones', 'form_registro', 'inspecciones', 'diseno', 'diseno_aprobar', 'taller', 'taller_supervisar',
  'caja', 'caja_reponer', 'dinero_aprobar']::text[]);

insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('dinero_solicitud', 'planilla', 'Solicitud de dinero por aprobar', 'Alguien pidió un adelanto o un préstamo.', true, 41, true),
  ('dinero_por_entregar', 'planilla', 'Dinero por entregar', 'Se aprobó un adelanto o préstamo: falta hacer la transferencia.', true, 42, true)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

create or replace function private.notify_money_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_to uuid[];
  v_name text := concat_ws(' ', new.first_name, new.last_name);
  v_kind text := case new.request_type when 'prestamo' then 'Préstamo' else 'Adelanto' end;
begin
  if tg_op = 'INSERT' and new.source = 'app' and new.status = 'requested' then
    select array_agg(p.id) into v_to from public.profiles p where 'dinero_aprobar' = any (p.modules);
    -- Nadie con el permiso marcado: que no se quede sin que nadie se entere.
    if v_to is null then select array_agg(p.id) into v_to from public.profiles p where p.role = 'admin'; end if;
    insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids, dedupe_key)
    values ('dinero_solicitud', 'dinero_solicitud', 'planilla', 'Solicitud de dinero por aprobar',
            concat_ws(' · ', v_name, v_kind, to_char(new.amount_cents / 100.0, 'FM$999G990D00'), nullif(btrim(new.reason), '')),
            '/personal/pagos?tab=prestamos', v_to, 'dinero_solicitud:' || new.id);
  elsif tg_op = 'UPDATE' and new.source = 'app' and new.status = 'approved' and old.loan_id is null and new.loan_id is not null then
    -- A quien paga (Planilla o Contratistas), no a quien acaba de aprobar.
    select array_agg(p.id) into v_to from public.profiles p
     where (case new.person_kind when 'contractor' then 'contratistas' else 'planilla' end) = any (p.modules)
       and not ('dinero_aprobar' = any (p.modules)) and p.id is distinct from new.decided_by;
    if v_to is null then select array_agg(p.id) into v_to from public.profiles p where p.role = 'admin'; end if;
    insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids, actor_id, dedupe_key)
    values ('dinero_por_entregar', 'dinero_por_entregar', 'planilla', 'Dinero por entregar',
            concat_ws(' · ', v_name, v_kind, to_char(new.approved_cents / 100.0, 'FM$999G990D00'),
              case when new.approved_installments = 1 then 'se descuenta en 1 quincena' else 'se descuenta en ' || new.approved_installments || ' quincenas' end),
            '/personal/pagos?tab=prestamos', v_to, new.decided_by, 'dinero_por_entregar:' || new.id);
  end if;
  return null;
end; $$;
drop trigger if exists money_requests_notify on public.money_requests;
create trigger money_requests_notify after insert or update on public.money_requests
  for each row execute function private.notify_money_request();

-- El préstamo que nace de una solicitud ya avisa con «Dinero por entregar»: sin el aviso repetido.
create or replace function private.notify_payroll_loan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if exists (select 1 from public.money_requests m where m.source = 'app' and m.status = 'approved' and m.loan_id is null
              and m.person_kind = 'employee' and m.person_id = new.employee_id) then return null; end if;
  select e.name into v_name from public.payroll_employees e where e.id = new.employee_id;
  insert into public.app_notifications(kind,type_key,title,body,href,actor_id)
  values ('payroll_loan','payroll_loan','Nuevo préstamo o adelanto',
    concat_ws(' · ',v_name,initcap(new.category),to_char(new.principal_cents / 100.0,'FM$999G999G990D00')), '/personal/pagos', (select auth.uid()));
  return null;
end; $$;

create or replace function private.notify_contractor_loan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if exists (select 1 from public.money_requests m where m.source = 'app' and m.status = 'approved' and m.loan_id is null
              and m.person_kind = 'contractor' and m.person_id = new.contractor_id) then return null; end if;
  select c.name into v_name from public.contractors c where c.id = new.contractor_id;
  insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id)
  values ('payroll_loan', 'payroll_loan', 'contratistas', 'Nuevo préstamo o adelanto',
          concat_ws(' · ', v_name || ' (contratista)', initcap(new.category), to_char(new.principal_cents / 100.0, 'FM$999G999G990D00')),
          '/personal/pagos', (select auth.uid()));
  return null;
end; $$;

-- Mientras se prueba: cerrada para todos menos los ids de `pilot`. Para abrirla: {"open": true}.
insert into public.app_settings (key, value) values ('money_requests', '{"open": false, "pilot": []}'::jsonb) on conflict (key) do nothing;
