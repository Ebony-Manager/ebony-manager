-- Caja menuda (dic 2026, con Carlos): sale de Jotform.
--
-- Cada caja tiene quien la maneja (su correo), un fondo y un tope de aviso:
--   · Caja del camión — Sebastián Canto (Alexis), fondo $100.
--   · Caja de oficina — Karina, fondo $200.
-- Quien la maneja anota cada gasto al momento desde el celular (monto, en qué, proyecto si aplica, foto del recibo o
-- captura). Karina (permiso «caja_reponer») ve todas las cajas y las repone: cuenta el efectivo, la diferencia con lo
-- que debería haber queda anotada, y se repone lo registrado (fondo fijo). Cuando el saldo baja de $30, le llega el aviso.
--
-- Permisos: «caja» = su propia caja; «caja_reponer» (dentro de Caja) = todas y reponer. La lectura va por RLS; lo que
-- se escribe, por funciones que revisan el permiso.

-- 1. Permisos nuevos.
alter table public.allowed_emails drop constraint if exists allowed_emails_modules_check;
alter table public.allowed_emails add constraint allowed_emails_modules_check
  check (modules <@ array['cotizacion', 'costos', 'proyectos', 'planilla', 'asistencia', 'contratistas', 'documentos',
                          'almacen', 'almacen_compras', 'almacen_costos', 'almacen_ajustes', 'almacen_herramientas', 'directorio',
                          'accesos', 'form_autorizaciones', 'form_registro', 'inspecciones', 'diseno', 'diseno_aprobar', 'taller',
                          'caja', 'caja_reponer']::text[]);

-- 2. Cajas y movimientos.
create table if not exists public.petty_cash_boxes (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  holder_email  text not null,
  fund_cents    integer not null check (fund_cents > 0),
  alert_cents   integer not null default 3000 check (alert_cents >= 0),
  drive_folder_id text,
  active        boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists public.petty_cash_entries (
  id               uuid primary key default gen_random_uuid(),
  box_id           uuid not null references public.petty_cash_boxes(id) on delete cascade,
  -- gasto (resta), reposicion (suma) o diferencia (al contar: negativa = faltante, positiva = sobrante).
  kind             text not null check (kind in ('gasto', 'reposicion', 'diferencia')),
  amount_cents     integer not null,
  category         text check (category in ('gasolina', 'transporte', 'suministros', 'herramienta', 'otro')),
  description      text,
  project_id       uuid references public.projects(id) on delete set null,
  photos           jsonb not null default '[]'::jsonb,
  spent_on         date not null default ((now() at time zone 'America/Panama')::date),
  -- Al contar en la reposición: el efectivo que había.
  counted_cents    integer,
  -- La reposición que cubrió este gasto (null = gasto del período abierto).
  replenishment_id uuid references public.petty_cash_entries(id) on delete set null,
  created_by       uuid references public.profiles(id) on delete set null,
  created_by_name  text,
  created_at       timestamptz not null default now(),
  constraint petty_cash_entries_amount check (
    (kind = 'gasto' and amount_cents > 0 and category is not null)
    or (kind = 'reposicion' and amount_cents >= 0)
    or kind = 'diferencia')
);
create index if not exists petty_cash_entries_box_idx on public.petty_cash_entries (box_id, created_at);
create index if not exists petty_cash_entries_open_idx on public.petty_cash_entries (box_id) where replenishment_id is null;

-- 3. Quién ve qué.
create or replace function private.my_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(p.email) from public.profiles p where p.id = (select auth.uid())
$$;
revoke all on function private.my_email() from public, anon;
grant execute on function private.my_email() to authenticated;

create or replace function private.petty_cash_can_see(p_box uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_module('caja_reponer')
      or exists (select 1 from public.petty_cash_boxes b where b.id = p_box and lower(b.holder_email) = private.my_email() and private.has_module('caja'))
$$;
revoke all on function private.petty_cash_can_see(uuid) from public, anon;
grant execute on function private.petty_cash_can_see(uuid) to authenticated;

alter table public.petty_cash_boxes enable row level security;
alter table public.petty_cash_entries enable row level security;
drop policy if exists petty_cash_boxes_read on public.petty_cash_boxes;
create policy petty_cash_boxes_read on public.petty_cash_boxes for select to authenticated using (private.petty_cash_can_see(id));
drop policy if exists petty_cash_entries_read on public.petty_cash_entries;
create policy petty_cash_entries_read on public.petty_cash_entries for select to authenticated using (private.petty_cash_can_see(box_id));
grant select on public.petty_cash_boxes, public.petty_cash_entries to authenticated;

-- 4. Saldo.
create or replace function private.petty_cash_balance(p_box uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case when kind = 'gasto' then -amount_cents else amount_cents end), 0)::integer
    from public.petty_cash_entries where box_id = p_box
$$;
revoke all on function private.petty_cash_balance(uuid) from public, anon, authenticated;

-- 5. Aviso: le llega a quien repone (si no hay nadie con el permiso, a los administradores).
insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('caja_baja', 'caja', 'Caja menuda por reponer', 'Una caja menuda bajó del tope de aviso ($30): hay que reponerla.', true, 190, true)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

create or replace function private.petty_cash_alert(p_box uuid, p_before integer, p_after integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.petty_cash_boxes;
  v_targets uuid[];
begin
  select * into b from public.petty_cash_boxes where id = p_box;
  if p_before < b.alert_cents or p_after >= b.alert_cents then return; end if;
  select array_agg(p.id) into v_targets from public.profiles p where 'caja_reponer' = any (p.modules);
  if v_targets is null then select array_agg(p.id) into v_targets from public.profiles p where p.role = 'admin'; end if;
  insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids)
  values ('caja_baja', 'caja_baja', 'caja', 'Caja menuda por reponer',
          b.name || ': quedan $' || to_char(p_after / 100.0, 'FM999990.00') || ' de $' || to_char(b.fund_cents / 100.0, 'FM999990.00') || '.',
          '/caja?caja=' || b.id, v_targets);
end; $$;
revoke all on function private.petty_cash_alert(uuid, integer, integer) from public, anon, authenticated;

-- 6. Anotar un gasto (quien maneja la caja o quien repone).
create or replace function public.petty_cash_add_expense(
  p_box uuid, p_amount_cents integer, p_category text, p_description text, p_project uuid, p_photos jsonb, p_spent_on date
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_before integer;
begin
  if not private.petty_cash_can_see(p_box) then raise exception 'No tienes permiso para esta caja.'; end if;
  if not exists (select 1 from public.petty_cash_boxes where id = p_box and active) then raise exception 'Esa caja no está activa.'; end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'Escribe el monto.'; end if;
  if nullif(btrim(p_description), '') is null then raise exception 'Escribe en qué fue.'; end if;
  if jsonb_array_length(coalesce(p_photos, '[]'::jsonb)) = 0 then raise exception 'Toma foto del recibo o de la captura.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_box::text));
  v_before := private.petty_cash_balance(p_box);
  insert into public.petty_cash_entries (box_id, kind, amount_cents, category, description, project_id, photos, spent_on, created_by, created_by_name)
  values (p_box, 'gasto', p_amount_cents, p_category, btrim(p_description), p_project, coalesce(p_photos, '[]'::jsonb),
          coalesce(p_spent_on, (now() at time zone 'America/Panama')::date), auth.uid(),
          (select coalesce(nullif(btrim(p.full_name), ''), p.email) from public.profiles p where p.id = auth.uid()))
  returning id into v_id;
  perform private.petty_cash_alert(p_box, v_before, v_before - p_amount_cents);
  return v_id;
end; $$;
revoke all on function public.petty_cash_add_expense(uuid, integer, text, text, uuid, jsonb, date) from public, anon;
grant execute on function public.petty_cash_add_expense(uuid, integer, text, text, uuid, jsonb, date) to authenticated;

-- 7. Borrar un gasto mal anotado (solo del período abierto: el suyo, o cualquiera quien repone).
create or replace function public.petty_cash_delete_expense(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e public.petty_cash_entries;
begin
  select * into e from public.petty_cash_entries where id = p_id;
  if e.id is null or e.kind <> 'gasto' then raise exception 'Ese gasto ya no existe.'; end if;
  if not private.petty_cash_can_see(e.box_id) then raise exception 'No tienes permiso para esta caja.'; end if;
  if e.replenishment_id is not null then raise exception 'Ese gasto ya se repuso: no se puede borrar.'; end if;
  if e.created_by is distinct from auth.uid() and not private.has_module('caja_reponer') then raise exception 'Solo quien lo anotó puede borrarlo.'; end if;
  delete from public.petty_cash_entries where id = p_id;
  return e.photos;
end; $$;
revoke all on function public.petty_cash_delete_expense(uuid) from public, anon;
grant execute on function public.petty_cash_delete_expense(uuid) to authenticated;

-- 8. Reponer: se cuenta el efectivo; la diferencia con lo que debería haber queda anotada; se agrega lo que se repone
--    y los gastos del período quedan cerrados con esta reposición.
create or replace function public.petty_cash_replenish(p_box uuid, p_counted_cents integer, p_amount_cents integer, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_expected integer;
  v_id uuid;
  v_first boolean;
  v_name text := (select coalesce(nullif(btrim(p.full_name), ''), p.email) from public.profiles p where p.id = auth.uid());
begin
  if not private.has_module('caja_reponer') then raise exception 'Solo quien repone la caja puede hacerlo.'; end if;
  if p_counted_cents is null or p_counted_cents < 0 then raise exception 'Escribe el efectivo que hay.'; end if;
  if p_amount_cents is null or p_amount_cents < 0 then raise exception 'Escribe cuánto repones.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_box::text));
  v_expected := private.petty_cash_balance(p_box);
  -- La primera vez (arranca en la app): lo que hay en efectivo es el saldo inicial, no un sobrante.
  v_first := not exists (select 1 from public.petty_cash_entries where box_id = p_box and kind = 'reposicion');
  insert into public.petty_cash_entries (box_id, kind, amount_cents, description, counted_cents, created_by, created_by_name)
  values (p_box, 'reposicion', p_amount_cents, nullif(btrim(p_note), ''), p_counted_cents, auth.uid(), v_name)
  returning id into v_id;
  if p_counted_cents <> v_expected then
    insert into public.petty_cash_entries (box_id, kind, amount_cents, description, replenishment_id, created_by, created_by_name)
    values (p_box, 'diferencia', p_counted_cents - v_expected,
            case when v_first then 'Saldo inicial' when p_counted_cents < v_expected then 'Faltante al contar' else 'Sobrante al contar' end,
            v_id, auth.uid(), v_name);
  end if;
  update public.petty_cash_entries set replenishment_id = v_id
   where box_id = p_box and kind = 'gasto' and replenishment_id is null;
  return v_id;
end; $$;
revoke all on function public.petty_cash_replenish(uuid, integer, integer, text) from public, anon;
grant execute on function public.petty_cash_replenish(uuid, integer, integer, text) to authenticated;

-- 9. Las dos cajas, y Karina con Caja y Reponer.
insert into public.petty_cash_boxes (name, holder_email, fund_cents, sort_order)
select * from (values ('Caja del camión', 'sebastiancanto400@gmail.com', 10000, 1), ('Caja de oficina', 'kariinacp1228@gmail.com', 20000, 2)) v(name, holder_email, fund_cents, sort_order)
 where not exists (select 1 from public.petty_cash_boxes);

alter table public.profiles disable trigger profiles_protect_privileged_columns;
update public.allowed_emails set modules = modules || array['caja', 'caja_reponer']
 where lower(email) = 'kariinacp1228@gmail.com' and not ('caja' = any (modules));
alter table public.profiles enable trigger profiles_protect_privileged_columns;

