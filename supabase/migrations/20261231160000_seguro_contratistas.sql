-- El seguro también cubre a los contratistas: mismas reglas que a los empleados (una de las dos personas por pendiente).
alter table public.insurance_tasks
  alter column employee_id drop not null,
  add column contractor_id uuid references public.contractors (id) on delete cascade,
  add column person_id uuid generated always as (coalesce(employee_id, contractor_id)) stored,
  add constraint insurance_tasks_one_person check (num_nonnulls(employee_id, contractor_id) = 1);
drop index public.insurance_tasks_open_idx;
create unique index insurance_tasks_open_idx on public.insurance_tasks (person_id) where outcome is null;
create index insurance_tasks_person_idx on public.insurance_tasks (person_id, created_at desc);
create index insurance_tasks_contractor_idx on public.insurance_tasks (contractor_id);

alter policy insurance_tasks_read on public.insurance_tasks
  using (case when contractor_id is null then private.has_module('planilla') else private.has_module('contratistas') end);

create or replace function private.notify_insurance_task() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  select name into v_name from (select id, name from public.payroll_employees union all select id, name from public.contractors) p
   where p.id = new.person_id;
  insert into public.app_notifications (kind, type_key, title, body, href)
  values ('seguro_pendiente', 'seguro_pendiente',
          case new.kind when 'alta' then 'Agregar al seguro: ' else 'Sacar del seguro: ' end || v_name,
          case new.kind when 'alta' then 'Ya cumplió un mes y sigue activo. Cuando esté en el seguro, márcalo en Personal → Staff.'
               else 'Se le dio de baja. Escribe a la aseguradora para no seguir pagando por esta persona y márcalo en Personal → Staff.' end,
          '/personal/staff');
  return null;
end; $$;

create or replace function private.insurance_on_status() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_last public.insurance_tasks;
  v_emp uuid := case when tg_table_name = 'payroll_employees' then new.id end;
  v_con uuid := case when tg_table_name = 'contractors' then new.id end;
begin
  if new.status = old.status then return null; end if;
  select * into v_last from public.insurance_tasks where person_id = new.id and outcome is not null order by created_at desc limit 1;
  if new.status = 'INACTIVE' then
    -- Un «agregar» sin marcar pudo haberse hecho: se cambia por «sacar», para que la oficina lo verifique.
    if exists (select 1 from public.insurance_tasks where person_id = new.id and outcome is null)
       or (v_last.kind = 'alta' and v_last.outcome = 'hecho')
       or (v_last.id is null and (new.start_date is null
           or new.start_date + interval '1 month' <= coalesce(new.end_date, private.panama_today())))
    then
      delete from public.insurance_tasks where person_id = new.id and outcome is null;
      insert into public.insurance_tasks (employee_id, contractor_id, kind) values (v_emp, v_con, 'baja');
    end if;
  else
    -- Reactivado: si aún no lo sacaban, no hay nada que hacer; si ya lo sacaron, hay que agregarlo otra vez.
    delete from public.insurance_tasks where person_id = new.id and outcome is null;
    if not found and v_last.kind = 'baja' and v_last.outcome = 'hecho' then
      insert into public.insurance_tasks (employee_id, contractor_id, kind) values (v_emp, v_con, 'alta');
    end if;
  end if;
  return null;
end; $$;
create trigger contractors_insurance after update of status on public.contractors
  for each row execute function private.insurance_on_status();

create or replace function public.insurance_month_reminders(p_token text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if p_token is null or not exists (
    select 1 from private.integration_tokens
     where name = 'almacen_resumen' and token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  ) then
    raise exception 'TOKEN_INVALIDO' using errcode = 'insufficient_privilege';
  end if;
  insert into public.insurance_tasks (employee_id, contractor_id, kind)
  select p.emp, p.con, 'alta'
    from (select id as emp, null::uuid as con, status, start_date from public.payroll_employees
          union all select null, id, status, start_date from public.contractors) p
   where p.status = 'ACTIVE' and p.start_date >= date '2026-11-01'
     and p.start_date + interval '1 month' <= private.panama_today()
     and not exists (select 1 from public.insurance_tasks t
                      where t.person_id = coalesce(p.emp, p.con) and (t.outcome is null
                         or (t.kind = 'alta' and (t.created_at at time zone 'America/Panama')::date >= p.start_date)));
  get diagnostics v_n = row_count;
  return v_n;
end; $$;

create or replace function public.resolve_insurance_task(p_id uuid, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.insurance_tasks
     set outcome = case when p_done then 'hecho' else 'no_aplica' end, done_at = now(), done_by = auth.uid()
   where id = p_id and outcome is null
     and case when contractor_id is null then private.has_module('planilla') else private.has_module('contratistas') end;
  if not found then raise exception 'Ese pendiente ya se marcó o no tienes permiso.'; end if;
end; $$;

update public.notification_types set description = 'Un empleado o contratista cumplió un mes y hay que agregarlo al seguro, o se le dio de baja y hay que sacarlo.'
 where key = 'seguro_pendiente';
