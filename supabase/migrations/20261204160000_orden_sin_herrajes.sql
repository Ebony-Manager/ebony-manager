-- Orden de producción: herrajes es requisito para enviar; si el proyecto no
-- lleva, la diseñadora marca «No aplica» (Carlos, 4 dic: que no se escape).
alter table public.production_orders add column if not exists no_hardware boolean not null default false;
