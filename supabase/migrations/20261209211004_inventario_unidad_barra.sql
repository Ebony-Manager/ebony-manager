-- Agrega Barra como unidad base, sin cambiar productos existentes.
alter table public.inventory_items drop constraint inventory_items_unit_check;
alter table public.inventory_items add constraint inventory_items_unit_check
  check (unit in ('unidad', 'barra', 'metro', 'caja', 'galon', 'botella', 'lamina', 'rollo', 'par', 'juego', 'kilo', 'pliego', 'bolsa'));
