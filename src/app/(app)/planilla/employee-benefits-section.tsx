"use client";

import * as React from "react";
import { LoadingBlock } from "@/components/shared/loading-block";
import { MoreHorizontal, PiggyBank } from "lucide-react";
import toast from "react-hot-toast";

import type { PayrollEmployee } from "@/types/planilla";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { FormDialog, Field } from "./form-dialog";
import { ProfileCard } from "@/components/shared/profile-card";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { currentPeriod, formatCents, type Period } from "@/lib/planilla/payroll-period";
import { VacationsRow } from "./vacations-card";
import { monthShort } from "@/lib/planilla/format";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { getEmployeeAnnualDetailAction, updateEmployeeAction } from "./actions";

type DetailRow = Awaited<ReturnType<typeof getEmployeeAnnualDetailAction>>[number];
type Concept = "decimo" | "vacacion" | "prima";

const CONCEPTS: { key: Concept; title: keyof typeof strings.planilla; accrued: (r: DetailRow) => number }[] = [
  { key: "decimo", title: "concept_decimo", accrued: (r) => r.decimoAccrualBenefitsCents ?? r.decimoAccrualCents },
  { key: "vacacion", title: "br_vacacion", accrued: (r) => r.vacationAccrualBenefitsCents ?? r.vacationAccrualCents },
  { key: "prima", title: "benefits_prima", accrued: (r) => r.primaAntiguedadAccrualCents },
];

/** Próxima fecha fija de cuota de décimo (15 abr / 15 ago / 15 dic). */
function nextDecimoDate(now: Period): { month: number; year: number } {
  const dates = [4, 8, 12];
  for (const m of dates) {
    if (m > now.month || (m === now.month && now.half === 1)) return { month: m, year: now.year };
  }
  return { month: 4, year: now.year + 1 };
}

/**
 * Prestaciones del empleado, para CONSULTAR (Carlos, 15 dic): lo que se paga se hace en la planilla (el décimo con
 * «Llenar décimo», las vacaciones con «Registrar vacaciones»). Una línea por concepto con su cifra; Vacaciones se
 * abre para ver períodos e historial; arriba, el total acumulado (lo que se le debería si se fuera hoy). En «···»
 * solo «Lleva prestaciones».
 */
export function EmployeeBenefitsSection({
  employee,
  initialDetail,
}: {
  employee: PayrollEmployee;
  initialDetail?: { year: number; rows: DetailRow[] };
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);
  const now = React.useMemo(() => currentPeriod(), []);

  const [rows, setRows] = React.useState<DetailRow[] | null>(initialDetail?.year === now.year ? initialDetail.rows : null);
  const [enabled, setEnabled] = React.useState(employee.benefitsEnabled);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [external, setExternal] = React.useState(employee.benefitsExternalCompany ?? "");
  const [externalOpen, setExternalOpen] = React.useState(false);
  const [externalDraft, setExternalDraft] = React.useState("");
  const [savingExternal, setSavingExternal] = React.useState(false);

  async function saveExternal() {
    setSavingExternal(true);
    try {
      await updateEmployeeAction(employee.id, { benefitsExternalCompany: externalDraft.trim() || null });
      setExternal(externalDraft.trim());
      setExternalOpen(false);
      toast.success(tt("benefits_external_saved"));
    } catch {
      toast.error(tt("load_failed"));
    } finally {
      setSavingExternal(false);
    }
  }

  const load = React.useCallback(() => {
    getEmployeeAnnualDetailAction(employee.id, now.year)
      .then(setRows)
      .catch((err) => {
        console.error("Planilla: no se pudieron cargar las prestaciones", err);
        toast.error(tt("load_failed"));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `tt` solo cambia con el idioma.
  }, [employee.id, now.year]);

  React.useEffect(() => {
    if (!rows && enabled) load();
  }, [rows, enabled, load]);

  const current = rows?.find((r) => r.month === now.month && r.half === now.half) ?? null;

  async function toggleEnabled(next: boolean) {
    // Apagarlas esconde todo el bloque (y se vuelven a prender solo desde «Editar datos»): que no pase sin querer.
    if (!next && !(await confirm({ title: tt("benefits_off_title"), message: tt("benefits_off_confirm"), confirmLabel: tt("benefits_off_ok") }))) return;
    setEnabled(next);
    try {
      await updateEmployeeAction(employee.id, { benefitsEnabled: next });
      toast.success(next ? tt("benefits_turned_on") : tt("benefits_turned_off"));
      load();
    } catch (err) {
      console.error("Planilla: no se pudo cambiar 'lleva prestaciones'", err);
      toast.error(tt("migration_pending"));
      setEnabled(!next);
    }
  }

  // Sin prestaciones: una línea para activarlas (ya no están en «Editar datos»).
  if (!enabled)
    return (
      <ProfileCard
        icon={PiggyBank}
        title={tt("benefits_title")}
        subtitle={tt("benefits_none")}
        action={
          <Button size="sm" variant="outline" className="h-8" onClick={() => void toggleEnabled(true)}>
            {tt("benefits_turn_on")}
          </Button>
        }
      >
        {null}
      </ProfileCard>
    );

  const nd = nextDecimoDate(now);

  return (
    <ProfileCard
      icon={PiggyBank}
      title={tt("benefits_title")}
      subtitle={
        external ? (
          <>
            {tt("benefits_external_note")} <span className="font-medium text-foreground">{external}</span>{" "}
            {tt("benefits_external_note2")}
          </>
        ) : undefined
      }
      action={
        <div className="flex items-center gap-2">
          {rows && current && (
            <span className="text-right text-xs text-muted-foreground">
              {tt("benefits_total")}{" "}
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {formatCents(current.decimoAccrualCents + current.vacationAccrualCents + current.primaAntiguedadAccrualCents)}
              </span>
            </span>
          )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label={tt("benefits_options")} title={tt("benefits_options")}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuItem onSelect={() =>
                window.setTimeout(() => {
                  setExternalDraft(external);
                  setExternalOpen(true);
                }, 0)
              }>{tt("f_benefits_external")}…</DropdownMenuItem>
            <DropdownMenuCheckboxItem checked={enabled} onCheckedChange={(v) => void toggleEnabled(v === true)}>
              {tt("f_benefits_enabled")}
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
        </div>
      }
    >
      {rows === null ? (
        <LoadingBlock rows={4} />
      ) : (
        <ul className="flex flex-col divide-y divide-border text-sm">
          {CONCEPTS.map((c) => (
            <React.Fragment key={c.key}>
              {c.key === "prima" && <VacationsRow employee={employee} />}
              {c.key !== "vacacion" && (
                <li className="flex items-start justify-between gap-3 py-2 first:pt-0">
                  <div className="min-w-0 pl-5">
                    <p className="text-foreground">{tt(c.title)}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.key === "decimo" ? `${tt("benefits_next_pay")} 15 ${monthShort(lang, nd.month)}` : tt("benefits_prima_hint")}
                    </p>
                  </div>
                  <p className="shrink-0 font-medium tabular-nums text-foreground">{formatCents(current ? c.accrued(current) : 0)}</p>
                </li>
              )}
            </React.Fragment>
          ))}
        </ul>
      )}
      {confirmDialog}
      {externalOpen && (
        <FormDialog
          open
          onOpenChange={setExternalOpen}
          title={tt("f_benefits_external")}
          description={tt("f_benefits_external_hint")}
          onSubmit={saveExternal}
          submitting={savingExternal}
          submitLabel={tt("action_save")}
          dirty={() => externalDraft.trim() !== external}
        >
          <Field label={tt("benefits_external_company")}>
            <Input value={externalDraft} onChange={(e) => setExternalDraft(e.target.value)} placeholder={tt("f_benefits_external_ph")} />
          </Field>
        </FormDialog>
      )}

    </ProfileCard>
  );
}

