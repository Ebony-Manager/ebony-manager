-- Registro de personal nuevo dentro de la app (/registro), en vez de JotForm.
-- Entra a la misma bandeja (staff_intake, source = 'app'), escrito por el servidor con la llave de servicio.
-- Los archivos quedan en staff-documents/intake/<id>/ (cédula, selfie y reglamento firmado).
-- Sin sentencias que borren objetos. Idempotente.

alter table public.payroll_employees add column if not exists shirt_size text;
alter table public.contractors       add column if not exists shirt_size text;

alter table public.staff_intake
  add column if not exists work_kind text check (work_kind is null or work_kind in ('employee', 'contractor')),
  add column if not exists shirt_size text,
  add column if not exists id_document_path text,
  add column if not exists photo_path text,
  add column if not exists rules_path text,
  add column if not exists rules_version int;

comment on column public.staff_intake.work_kind is 'Cómo dijo que trabaja: decide qué reglamento leyó y firmó.';
comment on column public.staff_intake.rules_path is 'Reglamento firmado (PDF) en staff-documents. Es la constancia: la ficha lo busca por person_id.';

create index if not exists staff_intake_person_idx on public.staff_intake (person_id) where rules_path is not null;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'staff_documents_intake_read') then
    create policy "staff_documents_intake_read" on storage.objects
      for select to authenticated
      using (bucket_id = 'staff-documents' and (storage.foldername(name))[1] = 'intake'
             and (private.has_module('planilla') or private.has_module('contratistas')));
  end if;
end;
$$;

-- El enlace del grupo de WhatsApp se entrega solo al terminar el registro. Va en app_settings, clave 'registration'
-- ({"whatsapp": "https://chat.whatsapp.com/…"}); no se escribe aquí para que no quede en el código.
