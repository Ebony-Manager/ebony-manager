"use client";

import * as React from "react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { checklistPoints, parseChecklist, type AuthorizationKind, type Checklists } from "@/lib/produccion/flow";
import { CheckText } from "@/app/(app)/taller/produccion/authorization-dialog";
import { useRt } from "@/app/(app)/taller/recepcion/reception-shared";
import { saveChecklistsAction } from "./actions";

const KINDS: readonly AuthorizationKind[] = ["pintura", "embalaje"];

/** Los checklists de las autorizaciones, como texto: se puede pegar el mismo mensaje que se aprobó por WhatsApp. */
export function ChecklistsForm({ initial }: { initial: Checklists }) {
  const { rt } = useRt();
  const [value, setValue] = React.useState(initial);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<AuthorizationKind>();

  const save = async () => {
    if (!validate(KINDS.map((k) => [k, checklistPoints(value[k]).length === 0, rt("err_checklist_empty")] as const))) return;
    setSaving(true);
    const res = await saveChecklistsAction(value);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(rt("checklists_saved"));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {KINDS.map((k) => (
          <Field key={k} label={rt(`checklist_${k}`)} required error={error(k)} hint={rt("checklist_points", { n: checklistPoints(value[k]).length })}>
            <Textarea
              rows={15}
              value={value[k]}
              onChange={(e) => {
                setValue((v) => ({ ...v, [k]: e.target.value }));
                clear(k);
              }}
            />
            {/* Así se ve en la ventana de autorización. */}
            <div className="mt-2 flex flex-col gap-2 rounded-lg bg-muted/40 px-3 py-2.5 text-sm">
              <p className="text-xs font-medium text-muted-foreground">{rt("checklist_preview")}</p>
              {parseChecklist(value[k]).map((g, gi) => (
                <div key={gi} className="flex flex-col gap-1">
                  {g.title && <p className="text-xs font-medium text-muted-foreground">{g.title}</p>}
                  {g.points.map((p, pi) => (
                    <p key={pi} className="flex items-start gap-2 text-foreground">
                      <span className="mt-0.5 size-4 shrink-0 rounded border border-border bg-card" aria-hidden />
                      <span className="min-w-0">
                        <CheckText text={p} />
                      </span>
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </Field>
        ))}
      </div>
      <Button className="self-end" disabled={saving} onClick={() => void save()}>
        {rt("asm_save")}
      </Button>
    </div>
  );
}
