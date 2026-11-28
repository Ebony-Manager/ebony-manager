-- «Lleva pintura» de cada ítem de Diseño, calculado de la cotización (no se pregunta al cotizar):
--   · ítem con receta: alguna pieza con acabado «pintado»;
--   · además (y para los de precio directo, sin piezas): la descripción o el nombre dicen poliuretano, lacado,
--     laca, pintado o pintura.
-- La diseñadora lo puede corregir en la ficha del ítem (es la excepción). La orden de producción solo pide color
-- de los ítems que llevan pintura.

create or replace function private.section_needs_paint(p_section uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.quote_lines l where l.section_id = p_section and l.finish = 'pintado')
      or exists (
           select 1 from public.quote_sections s
            where s.id = p_section
              and coalesce(s.description, '') || ' ' || coalesce(s.name, '') ~* '(poliuretano|lacad|\mlaca\M|pintad|pintura)'
         )
$$;
revoke all on function private.section_needs_paint(uuid) from public, anon;

create or replace function private.add_quote_items(p_quote uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_project uuid;
  v_next integer;
  v_count integer;
begin
  select project_id into v_project from public.quotes where id = p_quote and status = 'APROBADA';
  if v_project is null then return 0; end if;
  select coalesce(max(sort_order), 0) into v_next from public.project_items where project_id = v_project;
  insert into public.project_items (project_id, area, name, kind, sort_order, quote_section_id, notes, needs_paint)
  select v_project, btrim(s.location), coalesce(nullif(btrim(s.name), ''), s.kind, 'Ítem'), coalesce(s.kind, ''),
         v_next + row_number() over (order by s.sort_order), s.id, nullif(btrim(s.description), ''),
         private.section_needs_paint(s.id)
    from public.quote_sections s
   where s.quote_id = p_quote
     and not exists (select 1 from public.project_items i where i.quote_section_id = s.id);
  get diagnostics v_count = row_count;
  return v_count;
end; $$;

-- Los ítems que ya existen y vienen de una cotización: se recalcula. Los creados a mano quedan como estaban.
update public.project_items i
   set needs_paint = private.section_needs_paint(i.quote_section_id)
 where i.quote_section_id is not null;
