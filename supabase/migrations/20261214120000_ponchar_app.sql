-- Ponchar desde la app (Carlos, 14 dic): sale de Jotform. Cada empleado entra con su enlace personal (sin Google) a
-- «Mi espacio» y poncha: la hora la pone el sistema, selfie y ubicación obligatorias, la obra donde está; la primera
-- del día es entrada y la siguiente salida. Sin datos se guarda en el celular y se sube después: si la hora no se
-- pudo verificar o se sube otro día, queda «por revisar» y no cuenta hasta aprobarla. Cada ponchada avisa al celular.

-- 1. Ponchadas: la fuente «app» y lo que trae.
alter table public.attendance_punches drop constraint if exists attendance_punches_source_check;
alter table public.attendance_punches add constraint attendance_punches_source_check check (source in ('reloj', 'jotform', 'app'));
alter table public.attendance_punches
  add column if not exists employee_id uuid references public.payroll_employees(id) on delete set null,
  add column if not exists photo_path text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists accuracy_m integer,
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists at_taller boolean not null default false,
  add column if not exists offline boolean not null default false,
  -- Por qué hay que revisarla (null = no): 'hora_no_verificada', 'subida_tarde'.
  add column if not exists review_reason text,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null;
create index if not exists attendance_punches_employee_idx on public.attendance_punches (employee_id, punch_date);

-- 2. El enlace de cada empleado: se guarda solo su huella (sha-256); el enlace se ve una vez, al crearlo.
create table if not exists public.staff_app_access (
  employee_id  uuid primary key references public.payroll_employees(id) on delete cascade,
  token_hash   text not null unique,
  active       boolean not null default true,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.staff_app_access enable row level security;
drop policy if exists staff_app_access_read on public.staff_app_access;
create policy staff_app_access_read on public.staff_app_access for select to authenticated
  using (private.has_module('documentos') or private.has_module('asistencia') or private.has_module('planilla'));
grant select on public.staff_app_access to authenticated;

-- 3. Las selfies: bucket privado; las ve quien ve Asistencia (la app las sube con la llave de servicio).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('punch-photos', 'punch-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists punch_photos_read on storage.objects;
create policy punch_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'punch-photos' and (private.has_module('asistencia') or private.has_module('planilla')));

-- 4. Aviso de cada ponchada: al celular (sin correo), a quienes tienen Asistencia o Planilla.
insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('ponchada', 'asistencia', 'Ponchada desde la app', 'Alguien ponchó entrada o salida desde su celular: hora, obra y si hay que revisarla.', true, 60, false)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

-- 5. Aprobar una ponchada por revisar (Asistencia): solo esas dos columnas.
drop policy if exists attendance_punches_review on public.attendance_punches;
create policy attendance_punches_review on public.attendance_punches for update to authenticated
  using (private.has_module('asistencia') and review_reason is not null)
  with check (private.has_module('asistencia'));
grant update (approved_at, approved_by) on public.attendance_punches to authenticated;
