-- Caja menuda: aviso de cada gasto que anota quien maneja una caja (Sebastián en el camión) a quien repone (Karina),
-- solo campanita y celular, sin correo (Carlos, 8 dic). Lo que anota la propia Karina no avisa. Se apaga en
-- Settings → Notificaciones si molesta.

insert into public.notification_types (key, module, title, description, default_push, sort_order, email) values
  ('caja_gasto', 'caja', 'Gasto de caja menuda', 'Alguien anotó un gasto en su caja menuda (ej. el camión): monto, en qué y lo que queda.', true, 188, false)
on conflict (key) do update set module = excluded.module, title = excluded.title, description = excluded.description,
  default_push = excluded.default_push, sort_order = excluded.sort_order, email = excluded.email;

create or replace function public.petty_cash_add_expense(
  p_box uuid, p_amount_cents integer, p_category text, p_description text, p_project uuid, p_photos jsonb, p_spent_on date
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_before integer;
  v_name text := (select coalesce(nullif(btrim(p.full_name), ''), p.email) from public.profiles p where p.id = auth.uid());
  v_box text;
  v_targets uuid[];
begin
  if not private.petty_cash_can_see(p_box) then raise exception 'No tienes permiso para esta caja.'; end if;
  if not exists (select 1 from public.petty_cash_boxes where id = p_box and active) then raise exception 'Esa caja no está activa.'; end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'Escribe el monto.'; end if;
  if nullif(btrim(p_description), '') is null then raise exception 'Escribe en qué fue.'; end if;
  -- La foto es obligatoria; quien repone (Karina) puede anotar sin foto desde el chat con Claude.
  if jsonb_array_length(coalesce(p_photos, '[]'::jsonb)) = 0 and not private.has_module('caja_reponer') then
    raise exception 'Toma foto del recibo o de la captura.';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_box::text));
  v_before := private.petty_cash_balance(p_box);
  insert into public.petty_cash_entries (box_id, kind, amount_cents, category, description, project_id, photos, spent_on, created_by, created_by_name)
  values (p_box, 'gasto', p_amount_cents, p_category, btrim(p_description), p_project, coalesce(p_photos, '[]'::jsonb),
          coalesce(p_spent_on, (now() at time zone 'America/Panama')::date), auth.uid(), v_name)
  returning id into v_id;

  -- Aviso del gasto a quien repone (no si lo anotó quien repone).
  if not private.has_module('caja_reponer') then
    select name into v_box from public.petty_cash_boxes where id = p_box;
    select array_agg(p.id) into v_targets from public.profiles p where 'caja_reponer' = any (p.modules) and p.id is distinct from auth.uid();
    if v_targets is not null then
      insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
      values ('caja_gasto', 'caja_gasto', 'caja',
              coalesce(v_name, 'Alguien') || ' anotó $' || to_char(p_amount_cents / 100.0, 'FM999990.00') || ' · ' ||
                case p_category when 'gasolina' then 'Gasolina' when 'transporte' then 'InDrive / taxi' when 'suministros' then 'Suministros'
                                 when 'herramienta' then 'Herramienta' else 'Otro' end,
              btrim(p_description) || ' · ' || v_box || ': quedan $' || to_char((v_before - p_amount_cents) / 100.0, 'FM999990.00') || '.',
              '/caja?caja=' || p_box, auth.uid(), v_name, v_targets);
    end if;
  end if;

  perform private.petty_cash_alert(p_box, v_before, v_before - p_amount_cents);
  return v_id;
end; $$;
