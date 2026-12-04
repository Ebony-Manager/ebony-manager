-- Solicitudes de cotización que llegan por correo (ventas@ebonypanama.com).
-- Una tarea programada de Claude (en la cuenta de la empresa, con el Gmail de
-- ventas y el conector de Ebony Manager) lee el correo unas veces al día y,
-- solo con los pedidos de cotización, crea aquí una solicitud por revisar.
-- Ventas (Karina) la formaliza como oportunidad o la descarta (Carlos, 4 dic).
create table if not exists public.sales_requests (
  id uuid primary key default gen_random_uuid(),
  gmail_message_id text not null unique,
  gmail_thread_id text,
  gmail_link text,
  received_at timestamptz,
  from_name text,
  from_email text,
  phone text,
  sender_kind text not null default 'cliente' check (sender_kind in ('cliente', 'diseñadora', 'otro')),
  firm text,
  what text,
  location text,
  building text,
  unit text,
  summary text,
  attachments text,
  matched_client_id uuid references public.clients(id) on delete set null,
  status text not null default 'pendiente' check (status in ('pendiente', 'formalizada', 'descartada')),
  discard_reason text,
  opportunity_id uuid references public.sales_opportunities(id) on delete set null,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz
);
create index if not exists sales_requests_status_idx on public.sales_requests (status, received_at desc);

alter table public.sales_requests enable row level security;
drop policy if exists sales_requests_read on public.sales_requests;
create policy sales_requests_read on public.sales_requests for select to authenticated using (private.has_module('cotizacion'));
drop policy if exists sales_requests_insert on public.sales_requests;
create policy sales_requests_insert on public.sales_requests for insert to authenticated with check (private.has_module('cotizacion'));
drop policy if exists sales_requests_update on public.sales_requests;
create policy sales_requests_update on public.sales_requests for update to authenticated using (private.has_module('cotizacion')) with check (private.has_module('cotizacion'));

insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('solicitud_cotizacion', 'cotizacion', 'Nueva solicitud de cotización', 'Llegó por correo a ventas@ un pedido de cotización: revísalo en Seguimiento y formalízalo o descártalo.', true, 140, true)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

create or replace function private.sales_request_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_notifications (kind, type_key, module, title, body, href, dedupe_key)
  values ('solicitud_cotizacion', 'solicitud_cotizacion', 'cotizacion', 'Nueva solicitud de cotización',
          concat_ws(' · ', coalesce(nullif(btrim(new.from_name), ''), new.from_email), nullif(btrim(new.what), ''), nullif(btrim(new.location), '')),
          '/cotizacion/seguimiento?solicitudes=1', 'solicitud_cotizacion:' || new.id)
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return null;
end; $$;
drop trigger if exists sales_requests_notice on public.sales_requests;
create trigger sales_requests_notice after insert on public.sales_requests
  for each row execute function private.sales_request_notice();
