-- Recordatorio al pintor: una solicitud de muestras que sigue «Por hacer» desde un día hábil anterior le llega
-- como aviso cada día hábil (lunes a sábado, sin feriados) hasta que toque «Empezar». «En proceso» quiere decir que
-- el pintor la vio y está en ello (pidió el material, etc.). Lo corre el cron diario (7:00 de Panamá).

insert into public.notification_types (key, module, title, description, default_push, sort_order) values
  ('taller_not_started', 'taller', 'Muestras sin empezar', 'Recordatorio diario de una solicitud de muestras asignada a ti que todavía no empiezas.', true, 155)
on conflict (key) do update set module = excluded.module, title = excluded.title,
  description = excluded.description, default_push = excluded.default_push, sort_order = excluded.sort_order;

-- El usuario de la app de un contratista (null si no tiene acceso).
create or replace function private.user_of_contractor(p_contractor uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.id
    from public.allowed_emails a
    join public.profiles p on lower(p.email) = lower(a.email)
   where a.contractor_id = p_contractor
   limit 1
$$;
revoke all on function private.user_of_contractor(uuid) from public, anon;

create or replace function public.taller_not_started_notices(p_token text)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := private.panama_today();
  v_n integer;
begin
  if p_token is null or not exists (
    select 1 from private.integration_tokens
     where name = 'almacen_resumen' and token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  ) then
    raise exception 'TOKEN_INVALIDO' using errcode = 'insufficient_privilege';
  end if;
  -- Domingo o feriado: no se recuerda.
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
  return v_n;
end;
$$;
revoke all on function public.taller_not_started_notices(text) from public;
grant execute on function public.taller_not_started_notices(text) to anon, authenticated;
