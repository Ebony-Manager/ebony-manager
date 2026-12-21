-- Recordatorio a la diseñadora: una orden de producción devuelta «Por corregir» le llega como aviso cada día hábil
-- (lunes a sábado, sin feriados), desde el día siguiente a la devolución, hasta que la reenvíe. Corregir no demora
-- (Carlos, 21 dic). UN aviso por persona y por día, aunque tenga varias órdenes: las nombra todas. Lo corre el cron
-- diario (7:00 de Panamá), con el mismo token del resumen.

insert into public.notification_types (key, module, title, description, default_push, sort_order) values
  ('orden_por_corregir', 'diseno', 'Órdenes por corregir', 'Recordatorio diario de tus órdenes de producción devueltas que todavía no reenvías.', true, 84)
on conflict (key) do update set module = excluded.module, title = excluded.title,
  description = excluded.description, default_push = excluded.default_push, sort_order = excluded.sort_order;

create or replace function public.production_order_fix_reminders(p_token text)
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
  select 'orden_por_corregir', 'orden_por_corregir', 'diseno',
         case when count(*) = 1 then 'Orden por corregir' else count(*) || ' órdenes por corregir' end,
         string_agg(p.name || ' · ' || o.code || ' (devuelta hace ' || (v_today - (o.status_since at time zone 'America/Panama')::date)
                    || case when v_today - (o.status_since at time zone 'America/Panama')::date = 1 then ' día)' else ' días)' end,
                    ' · ' order by o.status_since)
           || case when count(*) = 1 then '. Corrígela y vuelve a enviarla.' else '. Corrígelas y vuelve a enviarlas.' end,
         '/diseno/orden/' || (array_agg(o.id order by o.status_since))[1],
         array[o.created_by],
         'orden_por_corregir:' || o.created_by || ':' || v_today
    from public.production_orders o
    join public.projects p on p.id = o.project_id
   where o.status = 'por_corregir' and o.created_by is not null
     and (o.status_since at time zone 'America/Panama')::date < v_today
   group by o.created_by
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.production_order_fix_reminders(text) from public;
grant execute on function public.production_order_fix_reminders(text) to anon, authenticated;
