-- Los adjuntos del correo (planos, fotos) que la tarea programada guardó en Drive, carpeta
-- «SOLICITUDES POR CORREO»: [{ "id": "<drive id>", "name": "plano.pdf" }]. Al formalizar pasan a la carpeta
-- de la oportunidad (INFORMACION DE CLIENTE); al descartar, a la papelera de Drive.
alter table public.sales_requests add column if not exists files jsonb not null default '[]'::jsonb;
