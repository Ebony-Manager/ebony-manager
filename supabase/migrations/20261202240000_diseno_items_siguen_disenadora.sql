-- Los ítems siguen a la diseñadora del proyecto. Antes, al cambiar la diseñadora de un proyecto, sus ítems se quedaban
-- con la anterior (y en el tablero salían «sin asignar»).
--  · Al quitar una diseñadora del proyecto: sus ítems pasan a la que queda si es una sola; si quedan varias o ninguna,
--    quedan sin asignar (para repartirlos).
--  · Al agregar una diseñadora y quedar una sola: los ítems sin asignar del proyecto pasan a ella.
create or replace function private.project_designer_items_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid := coalesce(new.project_id, old.project_id);
  v_only uuid;
begin
  select min(d.employee_id::text)::uuid into v_only
    from public.project_designers d where d.project_id = v_project having count(*) = 1;
  if tg_op = 'DELETE' then
    update public.project_items set designer_id = v_only
     where project_id = v_project and designer_id = old.employee_id;
  elsif v_only is not null then
    update public.project_items set designer_id = v_only
     where project_id = v_project and designer_id is null;
  end if;
  return null;
end; $$;
drop trigger if exists project_designers_items_follow on public.project_designers;
create trigger project_designers_items_follow after insert or delete on public.project_designers
  for each row execute function private.project_designer_items_follow();
