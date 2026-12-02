-- Espesores de 3 y 7 mm (Acacia Suave Mesura, Tropipanel 1 cara) en las reservas.
alter table public.material_reserve_lines drop constraint if exists material_reserve_lines_thickness_mm_check;
alter table public.material_reserve_lines add constraint material_reserve_lines_thickness_mm_check
  check (thickness_mm in (3, 6, 7, 9, 12, 15, 16, 18, 19, 25, 36));
