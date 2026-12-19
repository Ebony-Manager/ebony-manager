-- Cotización: el PDF y la vista previa también «por área» (Carlos, 19 dic): cada ubicación con sus ítems y su precio.
alter table public.quotes drop constraint if exists quotes_pdf_detail_check;
alter table public.quotes add constraint quotes_pdf_detail_check check (pdf_detail = any (array['section', 'area', 'line', 'total']));
