"use client";

import * as React from "react";
import { LoadingBlock } from "@/components/shared/loading-block";
import { PiggyBank } from "lucide-react";
import toast from "react-hot-toast";

import type { PayrollEmployee } from "@/types/planilla";
import { ProfileCard } from "@/components/shared/profile-card";
import { currentPeriod, formatCents, type Period } from "@/lib/planilla/payroll-period";
import { VacationsRow } from "./vacations-card";
import { monthShort } from "@/lib/planilla/format";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { getEmployeeAnnualDetailAction } from "./actions";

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
 * abre para ver períodos e historial; arriba, el total acumulado = la suma de las líneas. Sin
 * prestaciones no se dibuja; activarlas o quitarlas va en el engranaje de la ficha.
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
  const enabled = employee.benefitsEnabled;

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

  // Sin prestaciones no hay bloque: se activan y se quitan desde el engranaje de la ficha (Carlos, 16 dic).
  if (!enabled) return null;

  const nd = nextDecimoDate(now);

  return (
    <ProfileCard
      icon={PiggyBank}
      title={tt("benefits_title")}
      action={
        rows && current ? (
            <span className="text-right text-xs text-muted-foreground">
              {tt("benefits_total")}{" "}
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {formatCents(CONCEPTS.reduce((sum, c) => sum + c.accrued(current), 0))}
              </span>
            </span>
        ) : undefined
      }
    >
      {rows === null ? (
        <LoadingBlock rows={4} />
      ) : (
        <ul className="flex flex-col divide-y divide-border text-sm">
          {CONCEPTS.map((c) => (
            <React.Fragment key={c.key}>
              {c.key === "prima" && <VacationsRow employee={employee} totalCents={current ? (CONCEPTS[1].accrued(current)) : null} />}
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
    </ProfileCard>
  );
}

