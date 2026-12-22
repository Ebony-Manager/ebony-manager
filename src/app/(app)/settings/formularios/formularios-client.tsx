"use client";

import { ClipboardCheck, Palette } from "lucide-react";

import { PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { FormSection } from "@/components/shared/form-section";
import type { TallerPainter, VeneerType } from "@/types/taller";
import { PaintersView } from "@/app/(app)/taller/painters-view";
import { useTt } from "@/app/(app)/taller/shared";
import { useRt } from "@/app/(app)/taller/recepcion/reception-shared";
import type { Checklists } from "@/lib/produccion/flow";
import { ChecklistsForm } from "./checklists-form";

/** Settings → Formularios: una sección por formulario con lo que se puede configurar de él. */
export function FormulariosClient({ painters, veneers, checklists }: { painters: TallerPainter[]; veneers: VeneerType[]; checklists: Checklists }) {
  const { rt } = useRt();
  const { tt } = useTt();
  return (
    <div className={PAGE_CLASS}>
      <PageHeader title={tt("forms_title")} subtitle={tt("forms_subtitle")} />
      <FormSection icon={Palette} title={tt("form_samples")} note={tt("form_samples_note")}>
        <PaintersView painters={painters} veneers={veneers} />
      </FormSection>
      <FormSection icon={ClipboardCheck} title={rt("checklists_title")} note={rt("checklists_note")}>
        <ChecklistsForm initial={checklists} />
      </FormSection>
    </div>
  );
}
