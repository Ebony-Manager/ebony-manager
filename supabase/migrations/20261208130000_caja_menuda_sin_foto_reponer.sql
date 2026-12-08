-- Quien repone (Karina) puede anotar sin foto desde el chat con
--     Claude: en petty_cash_add_expense la foto se exige solo si no tiene «caja_reponer». La app la pide siempre.
create or replace function public.petty_cash_add_expense(
  p_box uuid, p_amount_cents integer, p_category text, p_description text, p_project uuid, p_photos jsonb, p_spent_on date
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_before integer;
begin
  if not private.petty_cash_can_see(p_box) then raise exception 'No tienes permiso para esta caja.'; end if;
  if not exists (select 1 from public.petty_cash_boxes where id = p_box and active) then raise exception 'Esa caja no está activa.'; end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'Escribe el monto.'; end if;
  if nullif(btrim(p_description), '') is null then raise exception 'Escribe en qué fue.'; end if;
  if jsonb_array_length(coalesce(p_photos, '[]'::jsonb)) = 0 and not private.has_module('caja_reponer') then
    raise exception 'Toma foto del recibo o de la captura.';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_box::text));
  v_before := private.petty_cash_balance(p_box);
  insert into public.petty_cash_entries (box_id, kind, amount_cents, category, description, project_id, photos, spent_on, created_by, created_by_name)
  values (p_box, 'gasto', p_amount_cents, p_category, btrim(p_description), p_project, coalesce(p_photos, '[]'::jsonb),
          coalesce(p_spent_on, (now() at time zone 'America/Panama')::date), auth.uid(),
          (select coalesce(nullif(btrim(p.full_name), ''), p.email) from public.profiles p where p.id = auth.uid()))
  returning id into v_id;
  perform private.petty_cash_alert(p_box, v_before, v_before - p_amount_cents);
  return v_id;
end; $$;
