-- Orden de producción: por ahora la mano de obra se sube como hojas (ebanistería y pintura), mientras se define la
-- calculadora de metrajes que se integrará con los contratos (Carlos, 10 dic). Breiner las ve al revisar la orden.
alter table public.production_order_files drop constraint if exists production_order_files_kind_check;
alter table public.production_order_files add constraint production_order_files_kind_check
  check (kind in ('hoja_ruta', 'despiece', 'optimizacion', 'cotizacion_proveedor', 'mano_obra_ebanisteria', 'mano_obra_pintura'));
