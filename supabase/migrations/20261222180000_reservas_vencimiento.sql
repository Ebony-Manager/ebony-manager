-- Reservas de material: fecha de vencimiento. Pasada esa fecha, el proveedor (sobre todo FDC) cobra almacenaje por los
-- tableros que siguen allá. Desde 5 días antes sale un correo cada día (también domingos y feriados: el almacenaje corre
-- igual) mientras queden tableros sin usar, y sigue después de vencida. UN aviso por persona y día, con todas sus reservas.
-- Le llega a quien hizo la reserva, a las diseñadoras de sus proyectos y a quienes aprueban órdenes (Carlos, 22 dic).

alter table public.material_reserves add column if not exists expires_on date;

insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('reserva_vence', 'diseno', 'Reservas por vencer', 'Desde 5 días antes de que venza una reserva con tableros sin usar, cada día: va a haber cobro por almacenaje.', false, 85, true)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

create or replace function public.material_reserve_expiry_reminders(p_token text)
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
  insert into public.app_notifications (kind, type_key, module, title, body, href, target_user_ids, dedupe_key)
  with due as (
    select r.id, r.created_by, r.expires_on, s.name || coalesce(' · ' || nullif(btrim(r.reference), ''), '') as label,
           (select sum(l.quantity - coalesce((select sum(u.quantity) from public.production_order_reserve_uses u where u.line_id = l.id), 0))
              from public.material_reserve_lines l where l.reserve_id = r.id) as remaining
      from public.material_reserves r
      join public.suppliers s on s.id = r.supplier_id
     where r.expires_on <= v_today + 5
  ), people as (
    select d.id as reserve_id, d.created_by as user_id from due d
    union
    select d.id, p.id from due d join public.profiles p on 'diseno_aprobar' = any (p.modules)
    union
    select d.id, p.id
      from due d
      join public.material_reserve_projects rp on rp.reserve_id = d.id
      join public.project_designers pd on pd.project_id = rp.project_id
      join public.allowed_emails a on a.employee_id = pd.employee_id
      join public.profiles p on lower(p.email) = lower(a.email)
  )
  select 'reserva_vence', 'reserva_vence', 'diseno',
         case when min(d.expires_on) < v_today then 'Reserva vencida: cobro por almacenaje'
              else 'Va a haber cobro por almacenaje' end,
         -- Una reserva por línea: el correo las muestra como lista.
         string_agg(d.label || ': ' || case when d.remaining = 1 then 'queda 1 tablero' else 'quedan ' || trim_scale(d.remaining) || ' tableros' end
                    || case when d.expires_on < v_today then ', venció el ' else ', vence el ' end || to_char(d.expires_on, 'DD/MM/YYYY')
                    || case d.expires_on - v_today when 0 then ' (hoy)' when 1 then ' (mañana)'
                         else case when d.expires_on > v_today then ' (en ' || (d.expires_on - v_today) || ' días)' else '' end end || '.',
                    E'\n' order by d.expires_on, d.label),
         '/diseno/reservas',
         array[pe.user_id],
         'reserva_vence:' || pe.user_id || ':' || v_today
    from due d
    join people pe on pe.reserve_id = d.id
   where d.remaining > 0 and pe.user_id is not null
   group by pe.user_id
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.material_reserve_expiry_reminders(text) from public;
grant execute on function public.material_reserve_expiry_reminders(text) to anon, authenticated;

-- Proveedores que no se usan para producción (Madex): siguen en el Directorio, pero no salen al escoger en reservas ni órdenes.
alter table public.suppliers add column if not exists for_production boolean not null default true;
update public.suppliers set for_production = false where name = 'Madex';

create or replace function public.production_supplier_options()
returns table(id uuid, name text, kind text)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.name, s.kind from public.suppliers s
   where s.active and s.for_production and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))
   order by s.name
$$;

create or replace function public.production_supplier_picks()
returns table(id uuid, name text, rubros text[], uses jsonb)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.name, s.rubros,
         coalesce((select jsonb_object_agg(u.supplies, u.n)
                     from (select ps.supplies, count(*) as n from public.production_order_suppliers ps
                            where ps.supplier_id = s.id group by ps.supplies) u), '{}'::jsonb)
    from public.suppliers s
   where s.active and s.for_production and (private.has_module('diseno') or private.has_module('proyectos') or private.has_module('contratistas'))
   order by s.name
$$;
