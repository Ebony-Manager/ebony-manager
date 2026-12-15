"use client";

import * as React from "react";
import { LoadingBlock } from "@/components/shared/loading-block";
import { BadgeCheck, MoreHorizontal, Palmtree, PiggyBank, Undo2 } from "lucide-react";
import toast from "react-hot-toast";

import type { PayrollEmployee } from "@/types/planilla";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProfileCard } from "@/components/shared/profile-card";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { MoneyInput } from "@/components/ui/money-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { currentPeriod, formatCents, periodOrdinal, type Period } from "@/lib/planilla/payroll-period";
import { VacationsRow } from "./vacations-card";
import { monthShort, shortPeriodLabel } from "@/lib/planilla/format";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { getEmployeeAnnualDetailAction, updateEmployeeAction, upsertPayrollEntryAction } from "./actions";
import { FormDialog, Field } from "./form-dialog";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ICON } from "@/lib/ui/concepts";

type DetailRow = Awaited<ReturnType<typeof getEmployeeAnnualDetailAction>>[number];
type Concept = "decimo" | "vacacion" | "prima";

const CONCEPTS: {
  key: Concept;
  title: keyof typeof strings.planilla;
  paid: (r: DetailRow) => number;
  accrued: (r: DetailRow) => number;
  field: "decimoPaidCents" | "vacationPaidCents" | "primaAntiguedadPaidCents";
}[] = [
  {
    key: "decimo",
    title: "concept_decimo",
    paid: (r) => r.entry?.decimoPaidCents ?? 0,
    accrued: (r) => r.decimoAccrualBenefitsCents ?? r.decimoAccrualCents,
    field: "decimoPaidCents",
  },
  {
    key: "vacacion",
    title: "br_vacacion",
    paid: (r) => r.entry?.vacationPaidCents ?? 0,
    accrued: (r) => r.vacationAccrualBenefitsCents ?? r.vacationAccrualCents,
    field: "vacationPaidCents",
  },
  {
    key: "prima",
    title: "benefits_prima",
    paid: (r) => r.entry?.primaAntiguedadPaidCents ?? 0,
    accrued: (r) => r.primaAntiguedadAccrualCents,
    field: "primaAntiguedadPaidCents",
  },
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
 * Prestaciones del empleado: décimo, vacación proporcional y prima de
 * antigüedad. Cada una muestra lo ACUMULADO a hoy (siempre sobre lo realmente
 * pagado, no sobre el sueldo base) y deja marcarla como pagada en una
 * quincena: al pagarla, el acumulado vuelve a empezar. También se puede
 * apagar por completo para quien no las lleva.
 *
 * Se usan una o dos veces al año (Carlos, 15 dic): una línea por concepto con su cifra a la derecha, y todas las
 * acciones (marcar pagado, deshacer, registrar vacaciones, «Lleva prestaciones») en el menú «···».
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
  const [paying, setPaying] = React.useState<Concept | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [registering, setRegistering] = React.useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const tv = (k: keyof typeof strings.planilla, vars?: Record<string, string>) => {
    let s = tt(k);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, v);
    return s;
  };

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

  const nowOrd = periodOrdinal(now.year, now.month, now.half);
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

  async function undoPayment(c: (typeof CONCEPTS)[number], r: DetailRow) {
    const ok = await confirm({
      title: tv("benefits_undo_concept", { c: tt(c.title) }),
      message: tt("benefits_undo_confirm"),
      confirmLabel: t(lang, strings.nav.confirm_undo),
    });
    if (!ok) return;
    setBusy(true);
    try {
      await upsertPayrollEntryAction({
        employeeId: employee.id,
        periodYear: r.year,
        periodMonth: r.month,
        periodHalf: r.half,
        [c.field]: 0,
      });
      load();
    } catch (err) {
      console.error("Planilla: no se pudo deshacer el pago", err);
      toast.error(tt("load_failed"));
    } finally {
      setBusy(false);
    }
  }

  const payingConcept = CONCEPTS.find((c) => c.key === paying) ?? null;

  // Sin prestaciones (la mayoría): no hay bloque. Se activan desde «Editar datos».
  if (!enabled) return null;

  // Último pago de cada concepto en el año (hasta hoy).
  const lastPaidOf = (c: (typeof CONCEPTS)[number]) =>
    rows ? [...rows].filter((r) => periodOrdinal(r.year, r.month, r.half) <= nowOrd && c.paid(r) > 0).pop() ?? null : null;
  const nd = nextDecimoDate(now);

  return (
    <ProfileCard
      icon={PiggyBank}
      title={tt("benefits_title")}
      subtitle={
        employee.benefitsExternalCompany ? (
          <>
            {tt("benefits_external_note")} <span className="font-medium text-foreground">{employee.benefitsExternalCompany}</span>{" "}
            {tt("benefits_external_note2")}
          </>
        ) : undefined
      }
      action={
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label={tt("benefits_options")} title={tt("benefits_options")}>
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {CONCEPTS.map((c) => (
              <DropdownMenuItem key={c.key} disabled={!rows} onSelect={() => window.setTimeout(() => setPaying(c.key), 0)}>
                <BadgeCheck className="size-3.5" />
                {tv("benefits_pay_concept", { c: tt(c.title) })}
              </DropdownMenuItem>
            ))}
            {CONCEPTS.map((c) => {
              const lp = lastPaidOf(c);
              return lp ? (
                <DropdownMenuItem key={`undo-${c.key}`} disabled={busy} onSelect={() => window.setTimeout(() => void undoPayment(c, lp), 0)}>
                  <Undo2 className="size-3.5" />
                  {tv("benefits_undo_concept", { c: tt(c.title) })}
                </DropdownMenuItem>
              ) : null;
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => window.setTimeout(() => setRegistering(true), 0)}>
              <Palmtree className="size-3.5" />
              {tt("vac_register")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem checked={enabled} onCheckedChange={(v) => void toggleEnabled(v === true)}>
              {tt("f_benefits_enabled")}
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      {rows === null ? (
        <LoadingBlock rows={4} />
      ) : (
        <ul className="flex flex-col divide-y divide-border text-sm">
          {CONCEPTS.map((c) => {
            const lp = lastPaidOf(c);
            const notes = [
              c.key === "decimo" ? `${tt("benefits_next_pay")} 15 ${monthShort(lang, nd.month)}` : null,
              c.key === "prima" ? tt("benefits_prima_hint") : null,
              lp ? tv("benefits_last_paid_line", { p: shortPeriodLabel(lang, lp), amount: formatCents(c.paid(lp)) }) : null,
            ].filter(Boolean);
            return (
              <li key={c.key} className="flex items-start justify-between gap-3 py-2 first:pt-0">
                <div className="min-w-0">
                  <p className="text-foreground">{tt(c.title)}</p>
                  {notes.length > 0 && <p className="text-xs text-muted-foreground">{notes.join(" · ")}</p>}
                </div>
                <p className="shrink-0 font-medium tabular-nums text-foreground">{formatCents(current ? c.accrued(current) : 0)}</p>
              </li>
            );
          })}
          <VacationsRow employee={employee} registering={registering} onRegisteringChange={setRegistering} />
        </ul>
      )}
      {confirmDialog}

      {payingConcept && rows && (
        <PayDialog
          employee={employee}
          concept={payingConcept}
          rows={rows}
          now={now}
          onClose={() => setPaying(null)}
          onSaved={() => {
            setPaying(null);
            load();
          }}
        />
      )}
    </ProfileCard>
  );
}

function PayDialog({
  employee,
  concept,
  rows,
  now,
  onClose,
  onSaved,
}: {
  employee: PayrollEmployee;
  concept: (typeof CONCEPTS)[number];
  rows: DetailRow[];
  now: Period;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);

  // Quincenas del año hasta la actual (más 2 por si se adelanta un pago).
  const options = rows.filter((r) => periodOrdinal(r.year, r.month, r.half) <= periodOrdinal(now.year, now.month, now.half) + 2);
  const keyOf = (r: { year: number; month: number; half: 1 | 2 }) => `${r.year}-${r.month}-${r.half}`;
  const [periodKey, setPeriodKey] = React.useState(`${now.year}-${now.month}-${now.half}`);
  const selected = options.find((r) => keyOf(r) === periodKey) ?? options[options.length - 1];
  const [amount, setAmount] = React.useState((concept.accrued(selected) / 100).toFixed(2));
  const [touched, setTouched] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"amount">();

  // Mientras no se haya escrito un monto a mano, sigue al acumulado de la quincena elegida.
  /* eslint-disable react-hooks/set-state-in-effect -- deriva de la quincena elegida. */
  React.useEffect(() => {
    if (!touched) setAmount((concept.accrued(selected) / 100).toFixed(2));
  }, [selected, concept, touched]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function onSubmit() {
    const cents = Math.round(parseFloat(amount || "0") * 100);
    if (!validate([["amount", !(cents > 0), tt("loan_f_amount_required")]])) return;
    setSubmitting(true);
    try {
      await upsertPayrollEntryAction({
        employeeId: employee.id,
        periodYear: selected.year,
        periodMonth: selected.month,
        periodHalf: selected.half,
        [concept.field]: cents,
      });
      toast.success(tt("benefits_paid_saved"));
      onSaved();
    } catch (err) {
      console.error("Planilla: no se pudo registrar el pago", err);
      toast.error(tt("load_failed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={`${tt("benefits_mark_paid")} · ${tt(concept.title)}`}
      description={`${tt("benefits_pay_desc")} ${tt("benefits_desc")}`}
      onSubmit={onSubmit}
      submitting={submitting}
      submitLabel={tt("action_save")}
      dirty={() => touched || periodKey !== `${now.year}-${now.month}-${now.half}`}
    >
      <Field label={tt("benefits_pay_period")} icon={ICON.period}>
        <Select value={periodKey} onValueChange={setPeriodKey}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-64">
            {options.map((r) => (
              <SelectItem key={keyOf(r)} value={keyOf(r)}>
                {shortPeriodLabel(lang, r)}
                {concept.paid(r) > 0 ? ` · ${tt("benefits_already_paid")}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label={tt("loan_f_amount")} required error={error("amount")}>
        <MoneyInput
          value={amount}
          onValueChange={(v) => {
            setTouched(true);
            setAmount(v);
            clear("amount");
          }}
          autoFocus
        />
        <p className="text-xs text-muted-foreground">
          {tt("benefits_accrued")}: {formatCents(concept.accrued(selected))}
        </p>
      </Field>
    </FormDialog>
  );
}
