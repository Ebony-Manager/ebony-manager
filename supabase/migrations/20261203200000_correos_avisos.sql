-- Correos de los avisos (dic 2026, con Carlos).
--
-- Los avisos de la app (app_notifications → app_notification_recipients) ya
-- llegan a la campanita y al celular. Ahora algunos tipos también salen por
-- correo: los que tienen `notification_types.email`. La app los manda
-- (lib/notifications/email.ts) y marca `email_sent_at` en cada destinatario.
-- Cada persona puede apagar el correo de un tipo (`email_enabled = false`).
--
-- Correos: orden de producción por revisar / revisada, proyecto aprobado
-- (admin y quien aprueba órdenes) y asignado (la diseñadora), producto
-- agotado (Almacén), muestras pendientes (el pintor: diario sin empezar, un
-- día sí y otro no ya empezadas), feriado por confirmar y falla de una
-- conexión (admin).

alter table public.notification_types add column if not exists email boolean not null default false;
alter table public.user_notification_preferences add column if not exists email_enabled boolean;
alter table public.user_notification_preferences alter column push_enabled drop not null;
alter table public.app_notification_recipients add column if not exists email_sent_at timestamptz;

-- Lo de antes no se manda por correo ahora.
update public.app_notification_recipients set email_sent_at = now() where email_sent_at is null;

create index if not exists app_notification_recipients_email_pending
  on public.app_notification_recipients (notification_id) where email_sent_at is null;

insert into public.notification_types (key, module, title, description, default_push, sort_order) values
  ('proyecto_aprobado', 'cotizacion', 'Nuevo proyecto aprobado', 'Ventas aprobó una cotización y quedó un proyecto activo.', true, 155),
  ('proyecto_asignado', 'diseno', 'Nuevo proyecto asignado', 'Te asignaron como diseñadora de un proyecto.', true, 165),
  ('taller_in_progress', 'taller', 'Muestras por terminar', 'Recordatorio (un día sí y otro no) de una solicitud de muestras que ya empezaste y todavía no terminas.', true, 165),
  ('integracion_falla', 'admin', 'Falla de una conexión', 'Una conexión (Jotform, Drive, el cron diario…) falló. Se revisa en Settings → Conexiones.', true, 170)
on conflict (key) do update set module = excluded.module, title = excluded.title,
  description = excluded.description, default_push = excluded.default_push, sort_order = excluded.sort_order;

update public.notification_types set email = key in (
  'orden_por_revisar', 'orden_revisada', 'proyecto_aprobado', 'proyecto_asignado',
  'warehouse_out_stock', 'taller_not_started', 'taller_in_progress', 'holiday_pending', 'integracion_falla'
);

-- ── Orden de producción: por revisar → admin y quien aprueba; revisada → además la diseñadora ──
create or replace function private.production_order_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_project text;
  v_title text;
  v_href text := '/diseno/orden/' || new.id;
  v_targets uuid[];
begin
  if tg_op = 'INSERT' then
    insert into public.production_order_events (order_id, kind, to_status) values (new.id, 'creada', new.status);
    return null;
  end if;
  if new.status is distinct from old.status then
    insert into public.production_order_events (order_id, kind, from_status, to_status, detail)
    values (new.id, 'estado', old.status, new.status, case when new.status = 'por_corregir' then new.review_note end);

    select coalesce(nullif(btrim(p.full_name), ''), p.email) into v_actor_name from public.profiles p where p.id = v_actor;
    select name into v_project from public.projects where id = new.project_id;
    v_title := v_project || ' · Orden ' || new.number;

    if new.status = 'en_revision' then
      select array_agg(p.id) into v_targets from public.profiles p
       where (p.role = 'admin' or 'diseno_aprobar' = any (p.modules)) and p.id is distinct from v_actor;
      if v_targets is not null then
        insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
        values ('orden_por_revisar', 'orden_por_revisar', 'diseno', 'Orden de producción por revisar', v_title, v_href, v_actor, v_actor_name, v_targets);
      end if;
    elsif new.status in ('aprobada', 'por_corregir') and old.status = 'en_revision' then
      select array_agg(distinct p.id) into v_targets from public.profiles p
       where (p.role = 'admin' or 'diseno_aprobar' = any (p.modules) or p.id = new.created_by)
         and p.id is distinct from v_actor;
      if v_targets is not null then
        insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
        values ('orden_revisada', 'orden_revisada', 'diseno',
                case when new.status = 'aprobada' then 'Orden de producción aprobada' else 'Orden de producción por corregir' end,
                case when new.status = 'aprobada' then v_title || '. Ponle la fecha de entrega a cada proveedor.'
                     else v_title || ': ' || new.review_note end,
                v_href, v_actor, v_actor_name, v_targets);
      end if;
    end if;
  end if;
  return null;
end; $$;

-- ── Proyecto aprobado (al aprobarse la oportunidad): admin y quien aprueba órdenes ──
create or replace function private.opportunity_approved_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_project text;
  v_client text;
  v_targets uuid[];
begin
  if new.stage <> 'aprobada' or old.stage = 'aprobada' or new.project_id is null then return null; end if;
  select coalesce(nullif(btrim(p.full_name), ''), p.email) into v_actor_name from public.profiles p where p.id = v_actor;
  select name into v_project from public.projects where id = new.project_id;
  select string_agg(c.name, ' · ' order by c.kind desc) into v_client
    from public.clients c where c.id in (new.designer_id, new.client_id);
  select array_agg(p.id) into v_targets from public.profiles p
   where (p.role = 'admin' or 'diseno_aprobar' = any (p.modules)) and p.id is distinct from v_actor;
  if v_targets is null then return null; end if;
  insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids, dedupe_key)
  values ('proyecto_aprobado', 'proyecto_aprobado', 'cotizacion', 'Nuevo proyecto aprobado',
          coalesce(v_project, new.title) || coalesce(' · ' || nullif(v_client, v_project), ''),
          '/proyectos/' || new.project_id, v_actor, v_actor_name, v_targets, 'proyecto_aprobado:' || new.id)
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return null;
end; $$;

drop trigger if exists sales_opportunity_approved_notice on public.sales_opportunities;
create trigger sales_opportunity_approved_notice
  after update of stage on public.sales_opportunities
  for each row execute function private.opportunity_approved_notice();

-- ── Proyecto asignado: la diseñadora (su usuario) al entrar al proyecto ──
create or replace function private.project_designer_assigned_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_user uuid;
  v_project text;
begin
  select p.id into v_user
    from public.allowed_emails a join public.profiles p on lower(p.email) = lower(a.email)
   where a.employee_id = new.employee_id limit 1;
  if v_user is null or v_user is not distinct from v_actor then return null; end if;
  select coalesce(nullif(btrim(p.full_name), ''), p.email) into v_actor_name from public.profiles p where p.id = v_actor;
  select name into v_project from public.projects where id = new.project_id;
  insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids, dedupe_key)
  values ('proyecto_asignado', 'proyecto_asignado', 'diseno', 'Nuevo proyecto asignado',
          coalesce(v_project, 'Proyecto') || '. Ya puedes coordinar la medición.',
          '/diseno', v_actor, v_actor_name, array[v_user], 'proyecto_asignado:' || new.project_id || ':' || new.employee_id)
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return null;
end; $$;

drop trigger if exists project_designer_assigned_notice on public.project_designers;
create trigger project_designer_assigned_notice
  after insert on public.project_designers
  for each row execute function private.project_designer_assigned_notice();

-- ── Muestras: sin empezar, todos los días; empezadas, un día sí y otro no ──
create or replace function public.taller_not_started_notices(p_token text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_today date := private.panama_today();
  v_n integer;
  v_m integer;
begin
  if p_token is null or not exists (
    select 1 from private.integration_tokens
     where name = 'almacen_resumen' and token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  ) then
    raise exception 'TOKEN_INVALIDO' using errcode = 'insufficient_privilege';
  end if;
  if extract(isodow from v_today) = 7
     or exists (select 1 from public.holidays h where h.date = v_today and h.status = 'confirmado') then
    return 0;
  end if;
  insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids, dedupe_key)
  select 'taller_not_started', 'taller_not_started', 'taller', 'Muestras sin empezar',
         w.title || ' · pedida el ' || to_char((w.created_at at time zone 'America/Panama')::date, 'DD/MM')
           || '. Tócala y dale «Empezar» cuando ya estés en ella.',
         '/taller?trabajo=' || w.id, array[u.user_id], 'taller_not_started:' || w.id || ':' || v_today
    from public.work_orders w
    cross join lateral (select private.user_of_contractor(w.assignee_contractor_id) as user_id) u
   where w.kind = 'muestra' and w.status = 'por_hacer' and w.assignee_contractor_id is not null
     and u.user_id is not null
     and (w.created_at at time zone 'America/Panama')::date < v_today
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_n = row_count;

  insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids, dedupe_key)
  select 'taller_in_progress', 'taller_in_progress', 'taller', 'Muestras por terminar',
         w.title || ' · empezada el ' || to_char((w.started_at at time zone 'America/Panama')::date, 'DD/MM')
           || '. Cuando la termines, márcala «Lista».',
         '/taller?trabajo=' || w.id, array[u.user_id], 'taller_in_progress:' || w.id || ':' || v_today
    from public.work_orders w
    cross join lateral (select private.user_of_contractor(w.assignee_contractor_id) as user_id) u
   where w.kind = 'muestra' and w.status = 'en_proceso' and w.assignee_contractor_id is not null
     and u.user_id is not null and w.started_at is not null
     and (v_today - (w.started_at at time zone 'America/Panama')::date) >= 2
     and (v_today - (w.started_at at time zone 'America/Panama')::date) % 2 = 0
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_m = row_count;
  return v_n + v_m;
end; $$;

-- ── Falla de una conexión: aviso al admin (uno por conexión al día) ──
create or replace function public.record_integration_run(p_token text, p_key text, p_ok boolean, p_detail text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_detail text := left(nullif(btrim(p_detail), ''), 500);
begin
  -- Un usuario de la app con sesión, o el cron / el webhook con su token.
  if auth.uid() is null and (p_token is null or not exists (
    select 1 from private.integration_tokens
     where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  )) then
    raise exception 'TOKEN_INVALIDO' using errcode = 'insufficient_privilege';
  end if;
  if p_key is null or p_key !~ '^[a-z0-9_:]{1,60}$' then raise exception 'Clave inválida'; end if;

  insert into public.integration_runs as r (key, last_ok_at, last_detail, last_error_at, last_error, updated_at)
  values (p_key,
          case when p_ok then now() end, case when p_ok then v_detail end,
          case when not p_ok then now() end, case when not p_ok then v_detail end,
          now())
  on conflict (key) do update
    set last_ok_at    = case when p_ok then now() else r.last_ok_at end,
        last_detail   = case when p_ok then v_detail else r.last_detail end,
        last_error_at = case when not p_ok then now() else r.last_error_at end,
        last_error    = case when not p_ok then v_detail else r.last_error end,
        updated_at    = now();

  -- Los «sin permiso» del conector (mcp) son de la persona, no una falla.
  if not p_ok and p_key not like 'mcp%' then
    insert into public.app_notifications (kind, type_key, module, title, body, href, dedupe_key)
    values ('integracion_falla', 'integracion_falla', 'admin', 'Falla de una conexión',
            p_key || coalesce(': ' || v_detail, ''), '/settings/conexiones',
            'integracion_falla:' || p_key || ':' || private.panama_today())
    on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
end; $$;
