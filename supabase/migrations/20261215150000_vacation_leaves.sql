-- Vacaciones por días: cada vacación registrada (del–al), lo que vale cada día y, en la planilla, los días de
-- vacación de cada quincena (se restan del sueldo de esa quincena y se pagan como vacación, al valor del período).
-- Ver src/lib/planilla/vacations.ts.

alter table public.payroll_employees
  add column if not exists vacation_opening_days integer check (vacation_opening_days is null or vacation_opening_days >= 0);

alter table public.payroll_entries
  add column if not exists vacation_days integer not null default 0 check (vacation_days between 0 and 16),
  add column if not exists vacation_days_cents integer not null default 0 check (vacation_days_cents >= 0);

create table if not exists public.vacation_leaves (
  id          uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.payroll_employees(id) on delete cascade,
  from_date   date not null,
  to_date     date not null check (to_date >= from_date),
  -- Ya descontada del saldo inicial (vacaciones de antes de la app): solo historial, no toca la planilla.
  in_opening  boolean not null default false,
  -- Cada día y lo que se paga por él: [{"d":"2026-12-24","c":3333}, …] (vacío si es solo historial).
  detail      jsonb not null default '[]',
  notes       text,
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists vacation_leaves_employee_idx on public.vacation_leaves (employee_id, from_date);

alter table public.vacation_leaves enable row level security;
drop policy if exists vacation_leaves_planilla_all on public.vacation_leaves;
create policy vacation_leaves_planilla_all on public.vacation_leaves for all to authenticated
  using (private.has_module('planilla')) with check (private.has_module('planilla'));
-- Asistencia las lee para no marcar falta en días de vacación.
drop policy if exists vacation_leaves_asistencia_read on public.vacation_leaves;
create policy vacation_leaves_asistencia_read on public.vacation_leaves for select to authenticated
  using (private.has_module('asistencia'));

-- Pagar toda la vacación en la quincena en que empieza (antes de salir). Cada quincena igual descuenta sus propios
-- días del sueldo; solo cambia en cuál se paga el valor de la vacación.
alter table public.vacation_leaves add column if not exists paid_upfront boolean not null default true;

-- Cuántos días de vacación se PAGAN en esta quincena (con pago por adelantado, todos en la primera); `vacation_days`
-- son los que caen en ella (salen del sueldo).
alter table public.payroll_entries add column if not exists vacation_paid_days integer not null default 0 check (vacation_paid_days >= 0);

-- Días pagados sin salir (se liquidan): gastan días y se pagan en la quincena de `from_date`, pero no salen del sueldo
-- ni de Asistencia. `detail` lleva un renglón por día pagado, todos con esa fecha.
alter table public.vacation_leaves add column if not exists payout boolean not null default false;
