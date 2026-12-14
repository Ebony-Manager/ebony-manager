-- Ponchar a un compañero: desde el enlace de otra persona (sin datos, sin batería…). Va siempre a «Ponchadas por
-- revisar» (review_reason = 'otro_celular'): Karina compara la selfie con la foto de Personal y aprueba o descarta.
-- `punched_by` = el dueño del celular (del enlace) que la hizo.
alter table public.attendance_punches
  add column if not exists punched_by uuid references public.payroll_employees(id) on delete set null;

-- Quien revisa la asistencia ve la foto de Personal para compararla con la selfie.
drop policy if exists employee_photos_asistencia_read on storage.objects;
create policy employee_photos_asistencia_read on storage.objects for select to authenticated
  using (bucket_id = 'employee-photos' and private.has_module('asistencia'));
