-- Taller por categoría: a quién se limita (p. ej. pintores → solo Muestras; operario de CNC → solo CNC) ve solo
-- los trabajos de su categoría (todos, también los de sus compañeros) más los que pidió, y solo mueve los que tiene
-- asignados (o pidió). Sin límite (null): administración, jefa de taller, diseñadoras… ven y mueven todo.
-- Se aplica aquí, en la base, no solo en la pantalla.

alter table public.allowed_emails add column if not exists taller_kinds text[];
alter table public.allowed_emails drop constraint if exists allowed_emails_taller_kinds;
alter table public.allowed_emails add constraint allowed_emails_taller_kinds
  check (taller_kinds is null or (cardinality(taller_kinds) > 0 and taller_kinds <@ array['cnc', 'muestra']::text[]));
comment on column public.allowed_emails.taller_kinds is 'Categorías de Taller que ve (null = todas). Solo ve y mueve lo suyo.';

-- Las categorías del usuario conectado (null = todas; un admin siempre todas).
create or replace function private.my_taller_kinds()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select case when p.role = 'admin' then null else a.taller_kinds end
    from public.profiles p
    left join public.allowed_emails a on lower(a.email) = lower(p.email)
   where p.id = auth.uid()
   limit 1
$$;
revoke all on function private.my_taller_kinds() from public, anon;
grant execute on function private.my_taller_kinds() to authenticated;

create or replace function public.my_taller_kinds()
returns text[] language sql stable security definer set search_path = ''
as $$ select private.my_taller_kinds() $$;
revoke all on function public.my_taller_kinds() from public, anon;
grant execute on function public.my_taller_kinds() to authenticated;

-- ¿Lo ve? Su categoría, o lo pidió él.
create or replace function private.taller_can_see(p_kind text, p_requested_by uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_module('taller') and (
    private.my_taller_kinds() is null or p_kind = any (private.my_taller_kinds()) or p_requested_by = auth.uid()
  )
$$;
revoke all on function private.taller_can_see(text, uuid) from public, anon;
grant execute on function private.taller_can_see(text, uuid) to authenticated;

-- ¿Lo puede mover? Sin límite: todo. Con límite: lo que tiene asignado (de su categoría) o lo que pidió.
create or replace function private.taller_can_act(p_order uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select private.has_module('taller') and (
      private.my_taller_kinds() is null
      or w.requested_by = auth.uid()
      or (w.kind = any (private.my_taller_kinds()) and (
            (w.assignee_contractor_id is not null and w.assignee_contractor_id = private.my_contractor_id())
         or (w.assignee_employee_id is not null and w.assignee_employee_id = private.my_employee_id())))
    )
      from public.work_orders w where w.id = p_order
  ), false)
$$;
revoke all on function private.taller_can_act(uuid) from public, anon;
grant execute on function private.taller_can_act(uuid) to authenticated;

-- Trabajos: ver según categoría; crear de su categoría; cambiar solo lo que puede mover.
drop policy if exists "work_orders_taller" on public.work_orders;
drop policy if exists "work_orders_read" on public.work_orders;
drop policy if exists "work_orders_insert" on public.work_orders;
drop policy if exists "work_orders_update" on public.work_orders;
drop policy if exists "work_orders_delete" on public.work_orders;
create policy "work_orders_read" on public.work_orders for select to authenticated
  using (private.taller_can_see(kind, requested_by));
create policy "work_orders_insert" on public.work_orders for insert to authenticated
  with check (private.has_module('taller') and (private.my_taller_kinds() is null or kind = any (private.my_taller_kinds())));
create policy "work_orders_update" on public.work_orders for update to authenticated
  using (private.taller_can_act(id)) with check (private.taller_can_see(kind, requested_by));
create policy "work_orders_delete" on public.work_orders for delete to authenticated
  using (private.taller_can_act(id));

-- Muestras y archivos: se ven con su trabajo; se cambian si se puede mover el trabajo.
drop policy if exists "paint_samples_taller" on public.paint_samples;
drop policy if exists "paint_samples_read" on public.paint_samples;
drop policy if exists "paint_samples_write" on public.paint_samples;
create policy "paint_samples_read" on public.paint_samples for select to authenticated
  using (exists (select 1 from public.work_orders w where w.id = work_order_id and private.taller_can_see(w.kind, w.requested_by)));
create policy "paint_samples_write" on public.paint_samples for all to authenticated
  using (private.taller_can_act(work_order_id)) with check (private.taller_can_act(work_order_id));

drop policy if exists "work_order_files_taller" on public.work_order_files;
drop policy if exists "work_order_files_read" on public.work_order_files;
drop policy if exists "work_order_files_write" on public.work_order_files;
create policy "work_order_files_read" on public.work_order_files for select to authenticated
  using (exists (select 1 from public.work_orders w where w.id = work_order_id and private.taller_can_see(w.kind, w.requested_by)));
create policy "work_order_files_write" on public.work_order_files for all to authenticated
  using (private.taller_can_act(work_order_id)) with check (private.taller_can_act(work_order_id));

drop policy if exists "work_order_events_taller_read" on public.work_order_events;
create policy "work_order_events_taller_read" on public.work_order_events for select to authenticated
  using (exists (select 1 from public.work_orders w where w.id = work_order_id and private.taller_can_see(w.kind, w.requested_by)));

-- Los de hoy: pintores → Muestras; Dimas Canto (CNC) → CNC.
update public.allowed_emails a set taller_kinds = array['muestra']
  from public.contractors c
 where c.id = a.contractor_id and c.name in ('Wilfredo Mendoza', 'Osnaider Cantillo');
update public.allowed_emails a set taller_kinds = array['cnc']
  from public.payroll_employees e
 where e.id = a.employee_id and e.name = 'Dimas Canto';
