-- Seguro del personal: recordatorio para la oficina de agregar al seguro a quien cumple un mes (y sigue activo) y de
-- sacarlo cuando se le da de baja. Cada pendiente se queda en Personal → Staff hasta que alguien lo marca.
create table public.insurance_tasks (
  id           uuid        primary key default gen_random_uuid(),
  employee_id  uuid        not null references public.payroll_employees (id) on delete cascade,
  kind         text        not null check (kind in ('alta', 'baja')),
  -- null = pendiente; «no_aplica» = no lleva seguro (alta) o no estaba en él (baja).
  outcome      text        check (outcome in ('hecho', 'no_aplica')),
  created_at   timestamptz not null default now(),
  done_at      timestamptz,
  done_by      uuid        references public.profiles (id) on delete set null
);
create unique index insurance_tasks_open_idx on public.insurance_tasks (employee_id) where outcome is null;
create index insurance_tasks_employee_idx on public.insurance_tasks (employee_id, created_at desc);
create index insurance_tasks_done_by_idx on public.insurance_tasks (done_by);
alter table public.insurance_tasks enable row level security;
create policy insurance_tasks_read on public.insurance_tasks for select to authenticated using (private.has_module('planilla'));
revoke all on public.insurance_tasks from anon, authenticated;
grant select on public.insurance_tasks to authenticated;

insert into public.notification_types (key, module, title, description, default_push, active, sort_order, email) values
  ('seguro_pendiente', 'planilla', 'Seguro del personal', 'Alguien cumplió un mes y hay que agregarlo al seguro, o se le dio de baja y hay que sacarlo.', true, true, 21, true);

create function private.notify_insurance_task() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  select name into v_name from public.payroll_employees where id = new.employee_id;
  insert into public.app_notifications (kind, type_key, title, body, href)
  values ('seguro_pendiente', 'seguro_pendiente',
          case new.kind when 'alta' then 'Agregar al seguro: ' else 'Sacar del seguro: ' end || v_name,
          case new.kind when 'alta' then 'Ya cumplió un mes y sigue activo. Cuando esté en el seguro, márcalo en Personal → Staff.'
               else 'Se le dio de baja. Escribe a la aseguradora para no seguir pagando por esta persona y márcalo en Personal → Staff.' end,
          '/personal/staff');
  return null;
end; $$;
create trigger insurance_tasks_notify after insert on public.insurance_tasks
  for each row execute function private.notify_insurance_task();

create function private.insurance_on_status() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_last public.insurance_tasks;
begin
  if new.status = old.status then return null; end if;
  select * into v_last from public.insurance_tasks where employee_id = new.id and outcome is not null order by created_at desc limit 1;
  if new.status = 'INACTIVE' then
    -- Un «agregar» sin marcar pudo haberse hecho: se cambia por «sacar», para que la oficina lo verifique.
    if exists (select 1 from public.insurance_tasks where employee_id = new.id and outcome is null)
       or (v_last.kind = 'alta' and v_last.outcome = 'hecho')
       or (v_last.id is null and (new.start_date is null
           or new.start_date + interval '1 month' <= coalesce(new.end_date, private.panama_today())))
    then
      delete from public.insurance_tasks where employee_id = new.id and outcome is null;
      insert into public.insurance_tasks (employee_id, kind) values (new.id, 'baja');
    end if;
  else
    -- Reactivado: si aún no lo sacaban, no hay nada que hacer; si ya lo sacaron, hay que agregarlo otra vez.
    delete from public.insurance_tasks where employee_id = new.id and outcome is null;
    if not found and v_last.kind = 'baja' and v_last.outcome = 'hecho' then
      insert into public.insurance_tasks (employee_id, kind) values (new.id, 'alta');
    end if;
  end if;
  return null;
end; $$;
create trigger payroll_employees_insurance after update of status on public.payroll_employees
  for each row execute function private.insurance_on_status();

-- Lo llama el cron diario (mismo token del resumen). Solo ingresos desde nov 2026: los de antes ya se manejaban a mano.
create function public.insurance_month_reminders(p_token text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if p_token is null or not exists (
    select 1 from private.integration_tokens
     where name = 'almacen_resumen' and token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  ) then
    raise exception 'TOKEN_INVALIDO' using errcode = 'insufficient_privilege';
  end if;
  insert into public.insurance_tasks (employee_id, kind)
  select e.id, 'alta' from public.payroll_employees e
   where e.status = 'ACTIVE' and e.start_date >= date '2026-11-01'
     and e.start_date + interval '1 month' <= private.panama_today()
     and not exists (select 1 from public.insurance_tasks t
                      where t.employee_id = e.id and (t.outcome is null
                         or (t.kind = 'alta' and (t.created_at at time zone 'America/Panama')::date >= e.start_date)));
  get diagnostics v_n = row_count;
  return v_n;
end; $$;

create function public.resolve_insurance_task(p_id uuid, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_module('planilla') then raise exception 'Sin permiso de Planilla.'; end if;
  update public.insurance_tasks
     set outcome = case when p_done then 'hecho' else 'no_aplica' end, done_at = now(), done_by = auth.uid()
   where id = p_id and outcome is null;
  if not found then raise exception 'Ese pendiente ya se marcó.'; end if;
end; $$;

revoke all on function private.notify_insurance_task() from public, anon, authenticated;
revoke all on function private.insurance_on_status() from public, anon, authenticated;
revoke all on function public.insurance_month_reminders(text) from public;
grant execute on function public.insurance_month_reminders(text) to anon, authenticated;
revoke all on function public.resolve_insurance_task(uuid, boolean) from public, anon;
grant execute on function public.resolve_insurance_task(uuid, boolean) to authenticated;
