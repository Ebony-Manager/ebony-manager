-- El aviso de la orden enviada a revisión: «Nueva orden de producción» la primera vez y «Orden de producción
-- corregida» cuando vuelve después de pedir corrección (Carlos, 4 dic). El resto igual.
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
        values ('orden_por_revisar', 'orden_por_revisar', 'diseno',
                case when old.status = 'por_corregir' then 'Orden de producción corregida' else 'Nueva orden de producción' end,
                v_title, v_href, v_actor, v_actor_name, v_targets);
      end if;
    elsif new.status in ('aprobada', 'por_corregir') and old.status = 'en_revision' then
      select array_agg(distinct p.id) into v_targets from public.profiles p
       where (p.role = 'admin' or 'diseno_aprobar' = any (p.modules) or p.id = new.created_by)
         and p.id is distinct from v_actor;
      if v_targets is not null then
        insert into public.app_notifications (kind, type_key, module, title, body, href, actor_id, actor_name, target_user_ids)
        values ('orden_revisada', 'orden_revisada', 'diseno',
                case when new.status = 'aprobada' then 'Orden de producción aprobada' else 'Corrección en orden de producción' end,
                case when new.status = 'aprobada' then v_title || '. Ponle la fecha de entrega a cada proveedor.'
                     else v_title || ': ' || new.review_note end,
                v_href, v_actor, v_actor_name, v_targets);
      end if;
    end if;
  end if;
  return null;
end; $$;
