-- Google Calendar de Ebony (Carlos, 5 dic): la app escribe en dos calendarios de la cuenta de la empresa,
-- «Entregas de proveedores» (la fecha de entrega de cada proveedor de una orden aprobada) y «Cumpleaños Ebony»
-- (empleados y contratistas activos). Cada evento que la app creó queda anotado aquí para moverlo o borrarlo.
-- La cuenta y los calendarios: app_settings 'google_calendar' = { owner, deliveries, birthdays }.
create table if not exists public.calendar_events (
  kind text not null check (kind in ('entrega', 'cumple_empleado', 'cumple_contratista')),
  ref_id uuid not null,
  calendar_id text not null,
  google_event_id text not null,
  fingerprint text not null,
  updated_at timestamptz not null default now(),
  primary key (kind, ref_id)
);
alter table public.calendar_events enable row level security;
-- Solo la app (con su llave de servicio) la toca; nadie la lee desde el navegador.
