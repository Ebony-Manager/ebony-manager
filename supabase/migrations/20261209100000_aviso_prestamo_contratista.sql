-- Los préstamos y descuentos de CONTRATISTAS también avisan (Carlos, 9 dic: los de Erick y Nolberto no llegaron).
-- Mismo aviso que los de empleados («Nuevo préstamo o adelanto», tipo payroll_loan), pero a quienes ven Contratistas
-- (y los administradores), en vez de a quienes ven Planilla.
create or replace function private.notify_contractor_loan()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  select c.name into v_name from public.contractors c where c.id = new.contractor_id;
  insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id)
  values ('payroll_loan', 'payroll_loan', 'contratistas', 'Nuevo préstamo o adelanto',
          concat_ws(' · ', v_name || ' (contratista)', initcap(new.category), to_char(new.principal_cents / 100.0, 'FM$999G999G990D00')),
          '/personal/pagos', (select auth.uid()));
  return null;
end; $$;
revoke all on function private.notify_contractor_loan() from public, anon, authenticated;

drop trigger if exists contractor_loans_notify on public.contractor_loans;
create trigger contractor_loans_notify after insert on public.contractor_loans
  for each row execute function private.notify_contractor_loan();
