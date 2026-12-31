"use client";

import * as React from "react";
import { LoadingBlock } from "@/components/shared/loading-block";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Landmark,
  Wallet,
  Banknote,
  Award,
  UserX,
  Timer,
  Check,
  CheckCheck,
  Pencil,
  TriangleAlert,
} from "lucide-react";
import toast from "react-hot-toast";

import type { LedgerCategory, PayrollEmployee, PayrollEntry } from "@/types/planilla";
import type { RegistroRow } from "@/services/payroll";
import { computePeriodTotalFromEntry } from "@/lib/planilla/payroll-accruals";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { currentPeriod, nextPeriod, previousPeriod, formatCents, monthLabel, type Period } from "@/lib/planilla/payroll-period";
import { PAYROLL_FOOT_BG_CLASS, payrollCategoryInk, type PayrollCategoryKey } from "@/lib/planilla/payroll-colors";
import { computeRegistroSimpleTotals } from "@/lib/planilla/payroll-registro-totals";
import { matchesEmployeeQuery, numberEmployees } from "@/lib/planilla/employee-search";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { fillDecimoAction, getDecimoToFillAction, getRegistroAction, upsertPayrollEntryAction } from "./actions";
import { LEDGER_CATEGORY_LABEL_KEY } from "./ledger-labels";
import { PayrollKpiCard } from "./payroll-kpi-card";
import { EmployeeSearchInput } from "./employee-search-input";
import { BankExportDialog } from "./bank-export-dialog";
import { QuincenaEntryDialog } from "./quincena-entry-dialog";
import { downloadQuincenaPdf } from "./quincena-pdf";
import { buildQuincenaReport } from "@/lib/planilla/quincena-report";
import { EmployeeAvatar } from "./employee-avatar";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";

type Row = RegistroRow;

/** Las columnas del recibo, de izquierda a derecha: Base + Extras −
 *  Asistencia − Préstamos y descuentos + Prestaciones = Neto. */
type AmountKey = "base" | "extras" | "asistencia" | "prestamos" | "prestaciones";
const AMOUNT_COLUMNS: { key: AmountKey; labelKey: keyof typeof strings.planilla; category: PayrollCategoryKey }[] = [
  { key: "base", labelKey: "col_salario_base", category: "salario" },
  { key: "extras", labelKey: "qe_extras", category: "bonos" },
  { key: "asistencia", labelKey: "qe_asistencia", category: "descuentos" },
  { key: "prestamos", labelKey: "col_prestamos_desc", category: "descuentoPrestamos" },
  { key: "prestaciones", labelKey: "col_prestaciones_simple", category: "decimo" },
];

/**
 * Personal → Pagos → Quincena: una fila por empleado activo, como un recibo
 * (Base + Extras − Asistencia − Préstamos y descuentos + Prestaciones =
 * Neto) y la casilla de Pagado. La tabla es para revisar: clic en una fila
 * abre la ventana para editar esa quincena (`QuincenaEntryDialog`). Las
 * horas y días descontados llegan desde Asistencia; las cuotas, desde
 * Préstamos y descuentos. Prestaciones (de temporada) solo aparece cuando
 * alguien tiene algo en la quincena. Al pasar el mouse por un monto se ve
 * su detalle.
 */
export function RegistroView({
  employees,
  onViewDetail,
  reloadSignal = 0,
}: {
  employees: PayrollEmployee[];
  /** Abre el detalle del empleado (opcional: en una pestaña, ej. "prestamos"). */
  onViewDetail: (employeeId: string, tab?: string) => void;
  /** Sube cuando algo cambió fuera de esta tabla (ej. un préstamo desde la ventana del empleado): se vuelve a leer la quincena. */
  reloadSignal?: number;
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.planilla) => t(lang, strings.planilla[k]);
  const deductionLabel = (c: LedgerCategory) => tt(LEDGER_CATEGORY_LABEL_KEY[c] as keyof typeof strings.planilla);

  const [period, setPeriod] = React.useState(() => currentPeriod());
  // `rows` recuerda A QUÉ quincena pertenecen los datos: mientras el fetch de
  // otra quincena no vuelve, no se pinta nada (ver `visibleRows`).
  const [rows, setRows] = React.useState<{ period: Period; data: Row[] } | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [bankOpen, setBankOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  // Buscador de empleado: la tabla se queda solo con quien coincida.
  const [query, setQuery] = React.useState("");

  // Quincena de décimo (1ª de abril, agosto, diciembre): quién lleva prestaciones y todavía no lo tiene puesto.
  const [decimoToFill, setDecimoToFill] = React.useState<{ key: string; list: { name: string; cents: number; paid: boolean }[] } | null>(null);
  const [fillingDecimo, setFillingDecimo] = React.useState(false);

  const load = React.useCallback(() => {
    const fetchedFor = period;
    startTransition(async () => {
      const data = await getRegistroAction(fetchedFor.year, fetchedFor.month, fetchedFor.half);
      setRows({ period: fetchedFor, data });
    });
    if (fetchedFor.half === 1 && [4, 8, 12].includes(fetchedFor.month))
      void getDecimoToFillAction(fetchedFor.year, fetchedFor.month)
        .then((list) => setDecimoToFill({ key: `${fetchedFor.year}-${fetchedFor.month}`, list }))
        .catch(() => setDecimoToFill(null));
  }, [period]);

  React.useEffect(() => {
    load();
  }, [load]);

  const firstSignal = React.useRef(true);
  React.useEffect(() => {
    if (firstSignal.current) {
      firstSignal.current = false;
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadSignal]);

  const samePeriod = (a: Period, b: Period) => a.year === b.year && a.month === b.month && a.half === b.half;
  const visibleRows = rows && samePeriod(rows.period, period) ? rows.data : null;
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [markingAll, setMarkingAll] = React.useState(false);
  // Período atado a los datos en pantalla: los guardados lo usan en vez del
  // `period` del closure, así nunca se le atribuye un valor a otra quincena.
  const dataPeriod = rows?.period ?? period;
  const fullRows = visibleRows ?? [];
  // El número de cada empleado se calcula sobre la lista COMPLETA; el filtro
  // Todos / Taller / Administrativo (que llega en `employees`) y la búsqueda
  // solo esconden filas, no renumeran.
  const employeeNumber = numberEmployees(fullRows.map((r) => r.employee.id));
  const allowedIds = new Set(employees.map((e) => e.id));
  const allRows = fullRows.filter((r) => allowedIds.has(r.employee.id));
  const shownRows = allRows.filter((r) => matchesEmployeeQuery(r.employee.name, query));
  const searching = query.trim() !== "";
  const shownTotalCents = shownRows.reduce((sum, r) => sum + r.total.totalCents, 0);
  const editing = fullRows.find((r) => r.employee.id === editingId) ?? null;

  function shiftPeriod(direction: -1 | 1) {
    setPeriod((p) => (direction === 1 ? nextPeriod(p) : previousPeriod(p.year, p.month, p.half)));
  }

  /** Marca / desmarca Pagado al instante y lo guarda en segundo plano. */
  async function togglePaid(employeeId: string, p: Period, paid: boolean) {
    const current = rows?.data.find((r) => r.employee.id === employeeId);
    if (current?.total.entry) {
      const entry: PayrollEntry = { ...current.total.entry, paid, paidAt: paid ? new Date().toISOString() : null };
      const total = computePeriodTotalFromEntry(entry, {
        debt: current.total.ledgerDebtCents,
        payment: current.total.ledgerPaymentCents,
      });
      setRows((prev) =>
        prev ? { ...prev, data: prev.data.map((r) => (r.employee.id === employeeId ? { ...r, total } : r)) } : prev
      );
    }
    try {
      await upsertPayrollEntryAction({ employeeId, periodYear: p.year, periodMonth: p.month, periodHalf: p.half, paid });
      if (!current?.total.entry) load();
    } catch (err) {
      console.error("Planilla: no se pudo guardar el cambio", err);
      toast.error(tt("save_failed"));
      load();
    }
  }

  /** Marca Pagado a todos los de la quincena (con el filtro de categoría, sin la búsqueda), con confirmación. */
  async function markAllPaid() {
    if (!visibleRows) return;
    const p = dataPeriod;
    const pending = allRows.filter((r) => !r.total.entry?.paid);
    if (pending.length === 0) return void toast(tt("paid_all_none"));
    const total = pending.reduce((sum, r) => sum + r.total.totalCents, 0);
    const ok = await confirm({
      title: tt("paid_all"),
      message: tt("paid_all_confirm").replace("{n}", String(pending.length)).replace("{t}", formatCents(total)),
      confirmLabel: tt("paid_all"),
    });
    if (!ok) return;
    setMarkingAll(true);
    const failed: string[] = [];
    for (const r of pending) {
      try {
        await upsertPayrollEntryAction({ employeeId: r.employee.id, periodYear: p.year, periodMonth: p.month, periodHalf: p.half, paid: true });
      } catch (err) {
        console.error("Planilla: no se pudo marcar pagado a", r.employee.name, err);
        failed.push(r.employee.name);
      }
    }
    setMarkingAll(false);
    if (failed.length) toast.error(`${tt("save_failed")}: ${failed.join(", ")}`, { duration: 10000 });
    else toast.success(tt("paid_all_done").replace("{n}", String(pending.length)));
    load();
  }

  /** PDF del resumen de la quincena que se está viendo (todos los empleados
   *  del período, no solo los de la búsqueda). */
  async function exportPdf() {
    if (!visibleRows) return;
    const p = dataPeriod;
    const quincena = `${p.half === 1 ? tt("quincena_1") : tt("quincena_2")} · ${monthLabel(lang, p.month)} ${p.year}`;
    const report = buildQuincenaReport(
      visibleRows.map(({ employee, total }) => ({
        employee,
        entry: total.entry,
        loanPaymentCents: total.ledgerPaymentCents,
        netCents: total.totalCents,
      }))
    );
    try {
      await downloadQuincenaPdf(
        report,
        {
          company: tt("pdf_company"),
          title: `${tt("pdf_title")} — ${quincena}`,
          // ui-allow: PDF: fecha de generación larga
          generated: `${tt("pdf_generated")} ${new Date().toLocaleDateString(lang === "en" ? "en-US" : "es-PA", { day: "numeric", month: "long", year: "numeric" })}`,
          columns: {
            n: "#",
            employee: tt("col_empleado"),
            base: tt("col_salario_base"),
            bonus: tt("qe_extras"),
            deductions: tt("qe_asistencia"),
            benefits: tt("col_prestaciones_simple"),
            loan: tt("col_prestamos_desc"),
            net: tt("pdf_col_net"),
            paid: tt("col_pagado"),
          },
          total: tt("col_total"),
          yes: tt("pdf_yes"),
          page: tt("pdf_page"),
        },
        `Planilla-${p.year}-${String(p.month).padStart(2, "0")}-${p.half}Q.pdf`
      );
    } catch (err) {
      console.error("Planilla: no se pudo generar el PDF", err);
      toast.error(tt("load_failed"));
    }
  }

  const quincenaLabel = (half: 1 | 2) => (half === 1 ? tt("quincena_1") : tt("quincena_2"));

  if (employees.length === 0) {
    return (
      <EmptyState size="page">
        {tt("empty_registro")}
      </EmptyState>
    );
  }

  /** Montos del recibo de una fila (con signo) y el detalle de cada uno, para el mouse. */
  // Quincena con vacación: cuántos días laborables (salario) y cuántos de vacación (y si la vacación se paga aquí o ya se pagó).
  const workDays = (e: PayrollEntry) => Math.max(0, 15 - (e.vacationDays ?? 0));
  const paidVacDays = (e: PayrollEntry) => (e.vacationPaidCents > 0 ? e.vacationPaidDays || e.vacationDays || 0 : 0);
  const vacSummary = (e: PayrollEntry) =>
    tt(paidVacDays(e) > 0 ? "vac_summary_paid" : "vac_summary_prepaid")
      .replace("{w}", String(workDays(e)))
      .replace("{n}", String(e.vacationDays ?? 0))
      .replace("{p}", String(paidVacDays(e)));

  function amountsOf(r: Row): Record<AmountKey, { cents: number; detail: string; note?: string }> {
    const e = r.total.entry;
    const s = computeRegistroSimpleTotals(e);
    const line = (label: string, cents: number, qty?: { n: number; unit: string }) =>
      cents ? `${label}${qty && qty.n ? ` (${qty.n} ${qty.unit})` : ""} · ${formatCents(cents)}` : "";
    const join = (...parts: string[]) => parts.filter(Boolean).join("\n");
    return {
      base: {
        cents: s.baseCents,
        detail: e?.vacationDays ? vacSummary(e) : tt("base_readonly_hint"),
        note: e?.vacationDays ? tt("vac_note_work").replace("{n}", String(workDays(e))) : undefined,
      },
      extras: {
        cents: s.bonificacionesCents,
        detail: join(
          line(tt("col_extra_hours"), e?.extraHoursCents ?? 0, { n: e?.extraHours ?? 0, unit: "h" }),
          line(tt("col_extra_days"), e?.extraDaysCents ?? 0, { n: e?.extraDays ?? 0, unit: "d" }),
          line(tt("col_bonos"), e?.bonusCents ?? 0),
          line(tt("col_dias_libres"), e?.diasLibresCents ?? 0),
          line(tt("li_viaticos"), e?.viaticosCents ?? 0)
        ),
      },
      asistencia: {
        cents: -s.descuentosCents,
        detail: join(
          line(tt("col_horas_desc"), e?.horasDescontadasCents ?? 0, { n: e?.horasDescontadas ?? 0, unit: "h" }),
          line(tt("col_dias_desc"), e?.diasDescontadosCents ?? 0, { n: e?.diasDescontados ?? 0, unit: "d" })
        ),
      },
      prestamos: {
        cents: -(r.total.ledgerPaymentCents + s.otrosDescuentosCents),
        detail: join(
          ...r.deductions.map((d) => `${deductionLabel(d.category)}${d.notes ? ` (${d.notes})` : ""} · ${formatCents(d.amountCents)}`),
          line(tt("li_otros_descuentos"), s.otrosDescuentosCents)
        ),
      },
      prestaciones: {
        cents: s.prestacionesCents,
        detail: join(
          line(tt("col_decimo"), e?.decimoPaidCents ?? 0),
          line(tt("col_vacacion"), e?.vacationPaidCents ?? 0, { n: e ? paidVacDays(e) : 0, unit: "d" }),
          line(tt("col_prima"), e?.primaAntiguedadPaidCents ?? 0)
        ),
        note: e && paidVacDays(e) > 0 ? tt("vac_note_vac").replace("{n}", String(paidVacDays(e))) : undefined,
      },
    };
  }

  // Prestaciones es de temporada: la columna solo aparece si alguien tiene algo.
  const showPrestaciones = allRows.some((r) => computeRegistroSimpleTotals(r.total.entry).prestacionesCents !== 0);
  const columns = AMOUNT_COLUMNS.filter((c) => c.key !== "prestaciones" || showPrestaciones);

  // Fila de KPIs — derivada de las mismas `rows` que pinta la tabla.
  const totalCents = allRows.reduce((sum, r) => sum + r.total.totalCents, 0);
  const loansCents = allRows.reduce((sum, r) => sum + r.total.ledgerPaymentCents + (r.total.entry?.otherDeductionCents ?? 0), 0);
  const decimoCents = allRows.reduce((sum, r) => sum + (r.total.entry?.decimoPaidCents ?? 0), 0);
  const pct = (part: number) => (totalCents > 0 ? `${((part / totalCents) * 100).toFixed(1)}% ${tt("kpi_pct_of_total")}` : "—");
  const asistenciaCents = allRows.reduce((sum, r) => sum + computeRegistroSimpleTotals(r.total.entry).descuentosCents, 0);
  const lateHours = allRows.reduce((sum, r) => sum + (r.total.entry?.horasDescontadas ?? 0), 0);
  const absentDays = allRows.reduce((sum, r) => sum + (r.total.entry?.diasDescontados ?? 0), 0);
  const overtimeCents = allRows.reduce((sum, r) => sum + (r.total.entry?.extraHoursCents ?? 0), 0);
  const overtimeHours = allRows.reduce((sum, r) => sum + (r.total.entry?.extraHours ?? 0), 0);
  const hoursLabel = (h: number) => `${Number(h.toFixed(2))} h`;
  const asistenciaLabel = `${hoursLabel(lateHours)} ${tt("kpi_late")} · ${Number(absentDays.toFixed(2))} ${tt("kpi_absent_days")}`;
  const thisYear = currentPeriod().year;
  const yearOptions = Array.from(new Set([...Array.from({ length: 5 }, (_, i) => thisYear - 3 + i), period.year])).sort(
    (a, b) => a - b
  );
  // Títulos de columna como en el resto de las tablas (texto normal, tenue), no en MAYÚSCULAS.
  const th = "whitespace-nowrap px-3 py-[11px] text-xs font-medium text-muted-foreground";

  const decimoAll =
    decimoToFill && decimoToFill.key === `${dataPeriod.year}-${dataPeriod.month}` && dataPeriod.half === 1 ? decimoToFill.list : [];
  const decimoPending = decimoAll.filter((x) => !x.paid);
  // Quincenas ya marcadas pagadas sin décimo: «Llenar décimo» no las toca; se avisa por si se marcaron por error.
  const decimoSkipped = decimoAll.filter((x) => x.paid);
  async function fillDecimo() {
    setFillingDecimo(true);
    try {
      const res = await fillDecimoAction(dataPeriod.year, dataPeriod.month);
      toast.success(tt("decimo_filled").replace("{n}", String(res.filled)).replace("{total}", formatCents(res.cents)));
      load();
    } catch {
      toast.error(tt("load_failed"));
    } finally {
      setFillingDecimo(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {(decimoPending.length > 0 || decimoSkipped.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
          <Award className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium text-foreground">{tt("decimo_banner_title")}</p>
            {decimoPending.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {tt("decimo_banner_body")
                  .replace("{n}", String(decimoPending.length))
                  .replace("{total}", formatCents(decimoPending.reduce((s, x) => s + x.cents, 0)))}{" "}
                {decimoPending.map((x) => `${x.name} ${formatCents(x.cents)}`).join(" · ")}
              </p>
            )}
            {decimoSkipped.length > 0 && (
              <p className="mt-1 flex items-start gap-1 text-xs text-warning">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {tt("decimo_skipped_paid").replace("{names}", decimoSkipped.map((x) => `${x.name} (${formatCents(x.cents)})`).join(", "))}
                </span>
              </p>
            )}
          </div>
          {decimoPending.length > 0 && (
            <Button size="sm" disabled={fillingDecimo} onClick={() => void fillDecimo()}>
              {tt("decimo_fill")}
            </Button>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-[14px] sm:grid-cols-3 lg:grid-cols-5">
        <PayrollKpiCard icon={Wallet} color="var(--payroll-total-due)" label={tt("kpi_total_due")} value={formatCents(totalCents)} sublabel={`${allRows.length} ${tt("kpi_employees_count")}`} />
        <PayrollKpiCard icon={Banknote} category="descuentoPrestamos" label={tt("kpi_loan_installments")} value={formatCents(loansCents)} sublabel={pct(loansCents)} />
        <PayrollKpiCard icon={Award} category="decimo" label={tt("kpi_decimo")} value={formatCents(decimoCents)} sublabel={pct(decimoCents)} />
        <PayrollKpiCard icon={UserX} category="descuentos" label={tt("kpi_asistencia")} value={formatCents(asistenciaCents)} sublabel={asistenciaLabel} />
        <PayrollKpiCard icon={Timer} category="bonos" label={tt("kpi_overtime")} value={formatCents(overtimeCents)} sublabel={hoursLabel(overtimeHours)} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex w-full items-center gap-0.5 rounded-lg border border-border bg-card px-1 sm:w-auto sm:gap-1">
          <Button variant="ghost" size="icon" className="size-8 sm:size-7" onClick={() => shiftPeriod(-1)}>
            <ChevronLeft className="size-4" />
          </Button>
          {/* Ir directo a una quincena: año + mes/quincena. */}
          <Select value={String(period.year)} onValueChange={(v) => setPeriod((p) => ({ ...p, year: Number(v) }))}>
            <SelectTrigger aria-label={tt("period_year_label")} className="h-7 w-[68px] border-0 bg-transparent px-1.5 text-sm font-medium shadow-none sm:w-[78px] sm:px-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={`${period.month}-${period.half}`}
            onValueChange={(v) => {
              const [m, h] = v.split("-").map(Number);
              setPeriod((p) => ({ ...p, month: m, half: h as 1 | 2 }));
            }}
          >
            {/* Ancho para «Septiembre · 2da Quincena» con la flecha aparte; si no cabe (celular angosto), se corta con «…» en vez de quedar debajo de la flecha (Carlos, 31 dic). */}
            <SelectTrigger aria-label={tt("period_pick_label")} className="h-7 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-sm sm:px-2 font-medium shadow-none sm:w-[240px] sm:flex-none [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-80">
              {Array.from({ length: 24 }, (_, i) => {
                const m = Math.floor(i / 2) + 1;
                const h = ((i % 2) + 1) as 1 | 2;
                return (
                  <SelectItem key={i} value={`${m}-${h}`}>
                    {monthLabel(lang, m)} · {quincenaLabel(h)}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="icon" className="size-8 sm:size-7" onClick={() => shiftPeriod(1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto"
          disabled={visibleRows === null || markingAll || allRows.every((r) => r.total.entry?.paid)}
          onClick={() => void markAllPaid()}
        >
          <CheckCheck className="size-3.5" />
          <span className="hidden sm:inline">{markingAll ? tt("saving") : tt("paid_all")}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" disabled={visibleRows === null}>
              <Download className="size-3.5" />
              {tt("export_menu")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setBankOpen(true)}>
              <Landmark className="size-3.5" />
              {tt("export_bank")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={exportPdf}>
              <FileText className="size-3.5" />
              {tt("export_pdf")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Buscador de empleado: solo, en su propia fila, sobre la tabla. */}
      <EmployeeSearchInput value={query} onChange={setQuery} className="w-full max-w-md" />

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-[860px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className={`${th} sticky left-0 z-20 bg-muted text-left`}>{tt("col_empleado")}</th>
              {columns.map((c) => (
                <th key={c.key} className={`${th} text-right`} style={{ color: payrollCategoryInk(c.category) }}>
                  {tt(c.labelKey)}
                </th>
              ))}
              <th className={`${th} text-right`}>{tt("qe_net")}</th>
              <th className={`${th} text-center`}>{tt("col_pagado")}</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {shownRows.map((r) => {
              const { employee, total } = r;
              const e = total.entry;
              const amounts = amountsOf(r);
              return (
                <tr
                  key={`${employee.id}-${dataPeriod.year}-${dataPeriod.month}-${dataPeriod.half}`}
                  className="group/row cursor-pointer border-b border-border transition-colors last:border-0 hover:bg-muted/40"
                  onClick={() => setEditingId(employee.id)}
                  title={tt("qe_row_hint")}
                >
                  <td className="sticky left-0 z-10 whitespace-nowrap bg-card py-[11px] pl-4 pr-3 font-semibold text-ink-900 group-hover/row:bg-muted">
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 shrink-0 text-right text-[11px] font-normal tabular-nums text-muted-foreground" title={tt("emp_number_title")}>
                        {employeeNumber.get(employee.id)}
                      </span>
                      <EmployeeAvatar name={employee.name} employeeId={employee.id} sortOrder={employee.sortOrder} />
                      <span className="text-[13px]">{employee.name}</span>
                      {(e?.vacationDays ?? 0) > 0 && (
                        <span title={vacSummary(e!)}>
                          <StatusBadge status="emp_vacaciones">{tt("vac_chip")}</StatusBadge>
                        </span>
                      )}
                    </div>
                  </td>
                  {columns.map((c) => {
                    const { cents, detail, note } = amounts[c.key];
                    const isLoans = c.key === "prestamos";
                    return (
                      <td
                        key={c.key}
                        className="px-3 py-[11px] text-right text-[12.5px] tabular-nums"
                        style={{ color: cents === 0 ? "var(--muted-foreground)" : payrollCategoryInk(c.category) }}
                        title={detail || undefined}
                        onClick={
                          isLoans && cents !== 0
                            ? (ev) => {
                                ev.stopPropagation();
                                onViewDetail(employee.id, "prestamos");
                              }
                            : undefined
                        }
                      >
                        <span className={isLoans && cents !== 0 ? "underline-offset-2 hover:underline" : undefined}>
                          {cents === 0 ? "–" : formatCents(cents)}
                        </span>
                        {note && <span className="block text-[10.5px] font-normal text-muted-foreground">{note}</span>}
                      </td>
                    );
                  })}
                  <td className="px-3 py-[11px] text-right text-[13.5px] font-bold tabular-nums text-ink-900">{formatCents(total.totalCents)}</td>
                  <td className="px-3 py-[11px]" onClick={(ev) => ev.stopPropagation()}>
                    <div className="flex justify-center">
                      <PaidToggle
                        paid={e?.paid ?? false}
                        label={tt("col_pagado")}
                        armLabel={e?.paid ? tt("paid_unmark_q") : tt("paid_mark_q")}
                        onConfirm={() => togglePaid(employee.id, dataPeriod, !(e?.paid ?? false))}
                      />
                    </div>
                  </td>
                  <td className="pr-3 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100">
                    <Pencil className="size-3.5" />
                  </td>
                </tr>
              );
            })}
          </tbody>
          {visibleRows && shownRows.length > 0 && (
            <tfoot>
              <tr className={`border-t border-border ${PAYROLL_FOOT_BG_CLASS}`}>
                <td className="py-3 pr-3 pl-3 text-right text-[12.5px] font-semibold text-ink-900/60" colSpan={1 + columns.length}>
                  {searching ? `${tt("emp_search_total")} (${shownRows.length})` : tt("total_quincena")}
                </td>
                <td className="px-3 py-3 text-right text-[14px] font-bold tabular-nums text-ink-900">{formatCents(shownTotalCents)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {searching && visibleRows !== null && shownRows.length === 0 && (
        <EmptyState>
          {tt("emp_search_empty")}
        </EmptyState>
      )}

      {confirmDialog}
      <BankExportDialog open={bankOpen} onOpenChange={setBankOpen} period={dataPeriod} rows={fullRows} />
      <QuincenaEntryDialog
        row={editing}
        period={dataPeriod}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditingId(null)}
        onSaved={load}
        onOpenLoans={(id) => onViewDetail(id, "prestamos")}
      />

      {(pending || visibleRows === null) && <LoadingBlock variant="table" />}
    </div>
  );
}

/**
 * La casilla de Pagado, en dos toques (marcar y desmarcar): el primero muestra
 * la pregunta al lado ("¿Pagado?" / "¿Quitar pagado?"), el segundo lo hace. Si
 * no se vuelve a tocar en 3 segundos, se cancela. Así un clic sin querer no cambia nada.
 */
function PaidToggle({ paid, label, armLabel, onConfirm }: { paid: boolean; label: string; armLabel: string; onConfirm: () => void }) {
  const [armed, setArmed] = React.useState(false);
  React.useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  const click = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    onConfirm();
  };
  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={paid}
        aria-label={armed ? armLabel : label}
        title={armed ? armLabel : label}
        onClick={click}
        className={
          paid
            ? `flex size-[18px] items-center justify-center rounded-[5px] bg-walnut ${armed ? "ring-2 ring-destructive ring-offset-1" : ""}`
            : `size-[18px] rounded-[5px] border-[1.5px] ${armed ? "border-primary ring-2 ring-primary/40 ring-offset-1" : "border-ink-900/20"}`
        }
      >
        {paid && <Check className="size-3 text-white" strokeWidth={2.4} />}
      </button>
      {armed && (
        <button
          type="button"
          onClick={click}
          className={`absolute right-full mr-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-white shadow-sm ${paid ? "bg-destructive" : "bg-primary"}`}
        >
          {armLabel}
        </button>
      )}
    </span>
  );
}
