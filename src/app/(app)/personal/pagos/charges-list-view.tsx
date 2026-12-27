"use client";

import * as React from "react";
import { LoadingBlock } from "@/components/shared/loading-block";
import { EmptyState } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ChevronDown, HandCoins, Hourglass, ListChecks, Percent } from "lucide-react";

import type { LoanOverviewRow, PayrollEmployee, PayrollLoanWithSchedule } from "@/types/planilla";
import type { ContractorLedgerCategory } from "@/types/contractors";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/lib/planilla/payroll-period";
import { formatDate, shortPeriodLabel } from "@/lib/planilla/format";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { contractorProfilePath, employeeProfilePath } from "@/lib/personal/paths";
import { getLoansAction, getLoansOverviewAction } from "../../planilla/actions";
import { EmployeeAvatar } from "../../planilla/employee-avatar";
import { KpiCard } from "@/components/shared/kpi-card";
import { LEDGER_CATEGORY_LABEL_KEY } from "../../planilla/ledger-labels";
import type { ChargeTypeFilter } from "../../planilla/employee-charges-tab";
import { ContractorAvatar } from "../../contratistas/contractor-avatar";
import type { ContractorsDashboardInput } from "../../contratistas/contractors-dashboard-view";
import { ContractorLoanCard } from "../../contratistas/contractor-loan-card";
import { ALL_LOAN_TYPES, EmployeeLoanCard } from "../../planilla/loans-panel";
import { ShowToggle } from "@/components/shared/page-header";

const CHARGE_CATEGORIES = new Set<string>(["prestamo", "adelanto", "herramienta", "dano", "indrive", "otro", "tercero"]);

/** Una fila de la lista: de un empleado o de un contratista, con el mismo formato. */
interface ChargeRow {
  key: string;
  kind: "employee" | "contractor";
  personId: string;
  personName: string;
  sortOrder: number;
  /** Préstamo de contratista en cuotas (para cancelar/borrar); null en los demás. */
  contractorLoanId: string | null;
  /** "tercero" solo existe para empleados. */
  category: ContractorLedgerCategory | "tercero";
  date: string;
  principalCents: number;
  interestCents: number;
  count: number;
  paidCount: number;
  paidCents: number;
  pendingCents: number;
  next: { label: string; amountCents: number } | null;
  cancelled: boolean;
  done: boolean;
  /** Préstamo de empleado (para desplegar su tarjeta); null en los demás. */
  employeeLoanId: string | null;
}

/**
 * Personal → Pagos → Préstamos y descuentos: UNA sola lista para empleados y
 * contratistas — préstamos, adelantos, herramientas, daños e InDrive, con su
 * avance ("1 de 3"), lo cobrado, lo que falta y la próxima cuota. A un
 * empleado la cuota se le descuenta en la planilla; a un contratista, en su
 * estado de cuenta (al empezar la quincena). Por defecto, lo vigente; el
 * historial (pagados, cancelados y los movimientos sueltos de contratistas)
 * se abre con un interruptor.
 */
export function ChargesListView({
  employees,
  contractors,
  showEmployees,
  showContractors,
  typeFilter,
  reloadSignal,
}: {
  /** Empleados que deja pasar el filtro Taller / Administrativo. */
  employees: PayrollEmployee[];
  contractors: ContractorsDashboardInput | null;
  showEmployees: boolean;
  showContractors: boolean;
  typeFilter: ChargeTypeFilter;
  reloadSignal: number;
}) {
  const { lang } = useLang();
  const tp = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);
  const ts = (k: keyof typeof strings.staff) => t(lang, strings.staff[k]);
  const router = useRouter();

  const [employeeLoans, setEmployeeLoans] = React.useState<LoanOverviewRow[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [history, setHistory] = React.useState(false);
  const [expanded, setExpanded] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    if (!showEmployees) return;
    getLoansOverviewAction()
      .then((r) => {
        setEmployeeLoans(r);
        setFailed(false);
      })
      .catch((err) => {
        console.error("Pagos: no se pudieron cargar los préstamos", err);
        setFailed(true);
      });
  }, [showEmployees]);

  React.useEffect(() => {
    load();
  }, [load, reloadSignal]);

  const rows = React.useMemo<ChargeRow[]>(() => {
    const out: ChargeRow[] = [];
    if (showEmployees) {
      const byId = new Map(employees.map((e) => [e.id, e]));
      for (const r of employeeLoans ?? []) {
        const emp = byId.get(r.employeeId);
        if (!emp) continue;
        out.push({
          key: `e-${r.loanId}`,
          kind: "employee",
          personId: emp.id,
          personName: emp.name,
          sortOrder: emp.sortOrder,
          contractorLoanId: null,
          category: r.category,
          date: r.requestDate,
          principalCents: r.principalCents,
          interestCents: r.interestCents,
          count: r.installmentCount,
          paidCount: r.paidCount,
          paidCents: r.paidCents,
          pendingCents: r.pendingCents,
          next: r.next ? { label: shortPeriodLabel(lang, r.next.period), amountCents: r.next.amountCents } : null,
          cancelled: r.status === "cancelled",
          done: r.status === "cancelled" || (r.installmentCount > 0 && r.pendingCents === 0),
          employeeLoanId: r.loanId,
        });
      }
    }
    if (showContractors && contractors) {
      const names = new Map(contractors.contractors.map((c) => [c.id, c.name]));
      for (const l of contractors.loans ?? []) {
        out.push({
          key: `c-${l.id}`,
          kind: "contractor",
          personId: l.contractorId,
          personName: names.get(l.contractorId) ?? "—",
          sortOrder: 0,
          contractorLoanId: l.id,
          category: l.category,
          date: l.requestDate,
          principalCents: l.principalCents,
          interestCents: l.interestCents,
          count: l.installmentCount,
          paidCount: l.dueCount,
          paidCents: l.dueCents,
          pendingCents: l.pendingCents,
          next: l.next ? { label: formatDate(lang, l.next.date), amountCents: l.next.amountCents } : null,
          cancelled: l.status === "cancelled",
          done: l.status === "cancelled" || l.pendingCents === 0,
          employeeLoanId: null,
        });
      }
      // Movimientos sueltos del estado de cuenta (lo registrado sin cuotas): ya descontados.
      contractors.entries
        .filter((e) => !e.loanId && CHARGE_CATEGORIES.has(e.category) && e.direction === "reduce")
        .forEach((e, i) =>
          out.push({
            key: `m-${e.contractorId}-${e.entryDate}-${i}`,
            kind: "contractor",
            personId: e.contractorId,
            personName: names.get(e.contractorId) ?? "—",
            sortOrder: 0,
            contractorLoanId: null,
            category: e.category,
            date: e.entryDate,
            principalCents: e.amountCents,
            interestCents: 0,
            count: 1,
            paidCount: 1,
            paidCents: e.amountCents,
            pendingCents: 0,
            next: null,
            cancelled: false,
            done: true,
            employeeLoanId: null,
          })
        );
    }
    return out.filter((r) => typeFilter === "all" || r.category === typeFilter);
  }, [employees, employeeLoans, contractors, showEmployees, showContractors, typeFilter, lang]);

  const active = rows.filter((r) => !r.done);
  // Los descuentos a terceros (ej. una financiera) no son dinero de Ebony: fuera de prestado / cobrado / por cobrar.
  const own = active.filter((r) => r.category !== "tercero");
  const kpiLent = own.reduce((s, r) => s + r.principalCents, 0);
  const kpiPending = own.reduce((s, r) => s + r.pendingCents, 0);
  const kpiCollected = own.reduce((s, r) => s + r.paidCents, 0);
  const thirdPartyPending = active.filter((r) => r.category === "tercero").reduce((s, r) => s + r.pendingCents, 0);
  // Intereses: lo pactado en lo no cancelado y la parte ya cobrada (proporcional a lo pagado).
  const interestAgreed = rows.filter((r) => !r.cancelled).reduce((s, r) => s + r.interestCents, 0);
  const interestCollected = rows.reduce((s, r) => {
    const total = r.principalCents + r.interestCents;
    return s + (r.interestCents > 0 && total > 0 ? Math.round(r.interestCents * Math.min(r.paidCents / total, 1)) : 0);
  }, 0);

  const shown = rows
    .filter((r) => history || !r.done)
    .sort((a, b) => Number(a.done) - Number(b.done) || b.date.localeCompare(a.date) || a.personName.localeCompare(b.personName));

  const profileHref = (r: ChargeRow) =>
    `${r.kind === "employee" ? employeeProfilePath(r.personId, "prestamos") : contractorProfilePath(r.personId, "prestamos")}#prestamos`;
  // Tocar la fila despliega ahí mismo la tarjeta del préstamo, la misma de la ficha (con sus acciones); la ficha queda a un enlace.
  const toggle = (r: ChargeRow) => setExpanded((k) => (k === r.key ? null : r.key));
  const th = "px-3 py-2 font-medium whitespace-nowrap";
  const typeLabel = (r: ChargeRow) =>
    t(lang, strings.planilla[LEDGER_CATEGORY_LABEL_KEY[r.category as keyof typeof LEDGER_CATEGORY_LABEL_KEY] as keyof typeof strings.planilla]);
  const contractorLoan = (r: ChargeRow) => (r.contractorLoanId ? contractors?.loans?.find((l) => l.id === r.contractorLoanId) : undefined);
  const detail = (r: ChargeRow) => (
    <div className="flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
      {r.employeeLoanId ? (
        <EmployeeLoanDetail employeeId={r.personId} loanId={r.employeeLoanId} onChanged={load} />
      ) : contractorLoan(r) ? (
        <ContractorLoanCard compact loan={contractorLoan(r)!} onChanged={() => router.refresh()} />
      ) : null}
      <Link href={profileHref(r)} className="self-start text-xs font-medium text-primary hover:underline">
        {t(lang, strings.contratistas.cl_open_profile)} →
      </Link>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard icon={HandCoins} tone="primary" label={tp("lo_kpi_lent")} value={formatCents(kpiLent)} />
        <KpiCard icon={CheckCircle2} tone="positive" label={tp("lo_kpi_collected")} value={formatCents(kpiCollected)} />
        <KpiCard
          icon={Hourglass}
          tone="warning"
          label={tp("lo_kpi_pending")}
          value={formatCents(kpiPending)}
          sublabel={thirdPartyPending > 0 ? `${tp("lo_kpi_third_party")} ${formatCents(thirdPartyPending)}` : undefined}
        />
        <KpiCard icon={ListChecks} label={tp("lo_kpi_count")} value={String(active.length)} />
        <KpiCard
          icon={Percent}
          tone="positive"
          className="max-lg:col-span-2"
          label={tp("lo_kpi_interest")}
          value={formatCents(interestCollected)}
          sublabel={`${tp("lo_kpi_interest_of")} ${formatCents(interestAgreed)}`}
        />
      </div>

      <ShowToggle className="self-end" checked={history} onChange={setHistory} label={tp("lo_show_history")} />

      {failed ? (
        <EmptyState size="page">
          <p>{tp("load_failed")}</p>
          <Button variant="outline" size="sm" onClick={load}>
            {tp("retry")}
          </Button>
        </EmptyState>
      ) : showEmployees && employeeLoans === null ? (
        <LoadingBlock variant="table" />
      ) : shown.length === 0 ? (
        <EmptyState size="page">{tp("lo_empty")}</EmptyState>
      ) : (
        <>
        {/* Celular: una tarjeta por préstamo o descuento. */}
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card sm:hidden">
          {shown.map((r) => {
            const pct = r.count > 0 ? Math.round((r.paidCount / r.count) * 100) : 0;
            return (
              <li key={r.key} className={`flex flex-col gap-2 px-3 py-3 active:bg-muted/40 ${r.done ? "text-muted-foreground" : ""}`} onClick={() => toggle(r)}>
                <div className="flex items-center gap-2.5">
                  {r.kind === "employee" ? (
                    <EmployeeAvatar name={r.personName} employeeId={r.personId} sortOrder={r.sortOrder} size="sm" />
                  ) : (
                    <ContractorAvatar name={r.personName} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{r.personName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {typeLabel(r)} · {formatDate(lang, r.date)}
                      {r.kind === "contractor" && ` · ${ts("kind_contractor")}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-foreground">{formatCents(r.done ? 0 : r.pendingCents)}</p>
                    <p className="text-[11px] tabular-nums text-muted-foreground">
                      {tp("loan_of")} {formatCents(r.principalCents + r.interestCents)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="h-full bg-walnut" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="whitespace-nowrap tabular-nums">
                    {r.paidCount} {tp("loan_of")} {r.count}
                  </span>
                  {r.cancelled && <span>({tp("lo_cancelled")})</span>}
                  {!r.cancelled && r.done && <span>({tp("lo_done")})</span>}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{!r.done && r.next ? `${tp("lo_col_next")}: ${r.next.label} · ${formatCents(r.next.amountCents)}` : ""}</span>
                  <ChevronDown className={`size-4 transition-transform ${expanded === r.key ? "rotate-180" : ""}`} aria-hidden />
                </div>
                {expanded === r.key && detail(r)}
              </li>
            );
          })}
          <li className="flex items-center justify-between bg-muted/40 px-3 py-2 text-xs font-medium">
            <span>{tp("lo_total")}</span>
            <span className="tabular-nums">
              {tp("lo_col_pending")} {formatCents(shown.filter((r) => !r.done).reduce((s, r) => s + r.pendingCents, 0))}
            </span>
          </li>
        </ul>
        <div className="hidden overflow-x-auto rounded-lg border border-border bg-card sm:block">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                <th className={th}>{ts("col_person")}</th>
                <th className={th}>{tp("lo_col_type")}</th>
                <th className={`${th} text-right`}>{tp("lo_col_amount")}</th>
                <th className={th}>{tp("lo_col_progress")}</th>
                <th className={`${th} text-right`}>{tp("lo_col_paid")}</th>
                <th className={`${th} text-right`}>{tp("lo_col_pending")}</th>
                <th className={th}>{tp("lo_col_next")}</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const pct = r.count > 0 ? Math.round((r.paidCount / r.count) * 100) : 0;
                const label = typeLabel(r);
                return (
                  <React.Fragment key={r.key}>
                  <tr
                    className={`cursor-pointer border-b border-border last:border-0 hover:bg-muted/30 ${r.done ? "text-muted-foreground" : ""}`}
                    onClick={() => toggle(r)}
                    aria-expanded={expanded === r.key}
                  >
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        {r.kind === "employee" ? (
                          <EmployeeAvatar name={r.personName} employeeId={r.personId} sortOrder={r.sortOrder} size="sm" />
                        ) : (
                          <ContractorAvatar name={r.personName} />
                        )}
                        <span className="font-medium text-foreground">{r.personName}</span>
                        <StatusBadge status={r.kind === "employee" ? "kind_employee" : "kind_contractor"}>
                          {ts(r.kind === "employee" ? "kind_employee" : "kind_contractor")}
                        </StatusBadge>
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {label}
                      <span className="ml-1 text-xs text-muted-foreground">· {formatDate(lang, r.date)}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCents(r.principalCents)}
                      {r.interestCents > 0 && (
                        <span className="block text-[11px] text-muted-foreground">
                          + {formatCents(r.interestCents)} {tp("lo_interest_short")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                          <div className="h-full bg-walnut" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="whitespace-nowrap text-xs tabular-nums">
                          {r.paidCount} {tp("loan_of")} {r.count}
                        </span>
                        {r.cancelled && <span className="text-xs">({tp("lo_cancelled")})</span>}
                        {!r.cancelled && r.done && <span className="text-xs">({tp("lo_done")})</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCents(r.paidCents)}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums text-foreground">
                      {formatCents(r.done ? 0 : r.pendingCents)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-xs">
                      {!r.done && r.next ? `${r.next.label} · ${formatCents(r.next.amountCents)}` : "—"}
                    </td>
                    <td className="px-2 py-2 text-right text-muted-foreground">
                      <ChevronDown className={`ml-auto size-4 transition-transform ${expanded === r.key ? "rotate-180" : ""}`} aria-hidden />
                    </td>
                  </tr>
                  {expanded === r.key && (
                    <tr className="border-b border-border bg-muted/20">
                      <td colSpan={8} className="px-4 py-3">
                        {detail(r)}
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/40 text-xs font-medium">
                <td className="px-3 py-2" colSpan={2}>
                  {tp("lo_total")}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatCents(shown.reduce((s, r) => s + r.principalCents, 0))}</td>
                <td />
                <td className="px-3 py-2 text-right tabular-nums">{formatCents(shown.reduce((s, r) => s + r.paidCents, 0))}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatCents(shown.filter((r) => !r.done).reduce((s, r) => s + r.pendingCents, 0))}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
        </>
      )}
    </div>
  );
}


/** La tarjeta del préstamo de un empleado, igual que en su ficha: trae sus cuotas al desplegarse. */
function EmployeeLoanDetail({ employeeId, loanId, onChanged }: { employeeId: string; loanId: string; onChanged: () => void }) {
  const [loans, setLoans] = React.useState<PayrollLoanWithSchedule[] | null>(null);
  const fetchLoans = React.useCallback(() => {
    getLoansAction(employeeId)
      .then(setLoans)
      .catch((err) => {
        console.error("Pagos: no se pudo cargar el préstamo", err);
        setLoans([]);
      });
  }, [employeeId]);
  React.useEffect(fetchLoans, [fetchLoans]);
  const loan = loans?.find((l) => l.id === loanId);
  if (loans === null) return <LoadingBlock rows={2} />;
  if (!loan) return null;
  return (
    <EmployeeLoanCard
      compact
      loan={loan}
      categories={[...ALL_LOAN_TYPES]}
      employeeId={employeeId}
      onChanged={() => {
        fetchLoans();
        onChanged();
      }}
    />
  );
}
