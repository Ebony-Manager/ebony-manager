"use server";

import { getConfirmedHolidays } from "@/services/holidays";
import { revalidatePath } from "next/cache";

import { requireModule } from "@/lib/auth/dal";
import { PAGOS_PATH, STAFF_PATH } from "@/lib/personal/paths";
import * as employees from "@/services/payroll-employees";
import * as payroll from "@/services/payroll";
import * as attendance from "@/services/attendance";
import * as vacations from "@/services/vacations";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import * as salary from "@/services/payroll-salary";
import * as positions from "@/services/payroll-positions";
import type { RawPunch } from "@/lib/attendance/types";
import { foldName } from "@/lib/attendance/parse";
import type { LoanCategory, LoanPaymentMethod } from "@/types/planilla";

// Planilla es para quien tiene el módulo `planilla` (el admin siempre):
// cada action verifica `requireModule("planilla")` al entrar (además de la
// RLS `private.has_module('planilla')` de las tablas). Un usuario sin el
// módulo que llame a un action a mano igual rebota.

const PATH = PAGOS_PATH;

// Los empleados se listan y se editan en Personal → Staff (la lista y la
// ficha `/personal/staff/empleados/[id]`): se revalida Planilla y todo Staff.
function revalidatePlanilla() {
  revalidatePath(PATH);
  revalidatePath(STAFF_PATH, "layout");
}

export async function createEmployeeAction(input: employees.CreatePayrollEmployeeInput) {
  await requireModule("planilla");
  const employee = await employees.createPayrollEmployee(input);
  revalidatePlanilla();
  return employee;
}

export async function updateEmployeeAction(id: string, input: employees.UpdatePayrollEmployeeInput) {
  await requireModule("planilla");
  await employees.updatePayrollEmployee(id, input);
  revalidatePlanilla();
}

export async function getRegistroAction(year: number, month: number, half: 1 | 2) {
  await requireModule("planilla");
  return payroll.getRegistroForPeriod(year, month, half);
}

// OJO: las acciones de quincena (esta, la de cantidades y duplicar) NO llaman
// a `revalidatePath`. Hacerlo obliga a Next a volver a renderizar TODA la
// página /planilla en el servidor (autenticación, empleados, posiciones…)
// después de cada clic y a esperar ese resultado antes de responder: era la
// causa de que cambiar el método de pago o marcar "Pagado" tardara. Registro
// pide sus propios datos por `getRegistroAction`, así que no lo necesita.
export async function upsertPayrollEntryAction(input: payroll.UpsertEntryInput) {
  await requireModule("planilla");
  return payroll.upsertEntry(input);
}

/** Quincena de décimo: quién lleva prestaciones y todavía no tiene el décimo puesto, con su acumulado. */
export async function getDecimoToFillAction(year: number, month: number) {
  await requireModule("planilla");
  return payroll.getDecimoToFill(year, month);
}

/** «Llenar décimo»: le pone a cada uno su acumulado en la quincena (solo a quien sigue sin él). Devuelve cuántos. */
export async function fillDecimoAction(year: number, month: number) {
  await requireModule("planilla");
  const list = (await payroll.getDecimoToFill(year, month)).filter((x) => !x.paid);
  for (const x of list) await payroll.upsertEntry({ employeeId: x.employeeId, periodYear: year, periodMonth: month, periodHalf: 1, decimoPaidCents: x.cents });
  return { filled: list.length, cents: list.reduce((s, x) => s + x.cents, 0) };
}

/** Borra las horas/días descontados y las horas extra de la quincena (rehacer una importación). */
export async function clearPeriodHoursAction(year: number, month: number, half: 1 | 2) {
  await requireModule("planilla", "asistencia");
  return { cleared: await payroll.clearPeriodHours(year, month, half) };
}

// Asistencia: ponchadas guardadas (reloj por archivo, Jotform por webhook).
// Ver y revisar días pide solo Asistencia (sin Planilla no hay dinero en
// juego); subir el reloj, vincular nombres y pasar a la Quincena piden las dos.
export async function getAttendanceAction(from: string, to: string) {
  await requireModule("asistencia");
  const [punches, links, status, resolutions, holidays, toReview, vacationDays] = await Promise.all([
    attendance.getPunches(from, to),
    attendance.getNameLinks(),
    attendance.getAttendanceStatus(),
    attendance.getResolutions(from, to),
    getConfirmedHolidays(from, to),
    attendance.getPunchesToReview(from, to).catch(() => []),
    vacations.getVacationDays(from, to).catch(() => []),
  ]);
  return { punches, links, status, resolutions, holidays, toReview, vacationDays };
}

/** «Mapa de hoy» de Asistencia: dónde ponchó cada quien ese día desde la app. */
export async function getMapPunchesAction(date: string) {
  await requireModule("asistencia");
  return attendance.getMapPunches(date);
}

/** Ponchada de la app por revisar: aprobar (cuenta) o descartar (se borra). */
export async function reviewPunchAction(id: string, approve: boolean) {
  const profile = await requireModule("asistencia");
  await attendance.reviewPunch(id, approve, profile.id);
}

/** Deshace un vínculo nombre → empleado (vuelve a salir como "sin vincular"). */
export async function unlinkAttendanceNameAction(nameKey: string) {
  await requireModule("planilla", "asistencia");
  await attendance.deleteNameLink(nameKey);
}

/** Revisar un día: hora real de entrada y/o salida (null y null = no vino). */
export async function resolveAttendanceDayAction(input: {
  employeeId: string;
  date: string;
  arrival: number | null;
  departure: number | null;
  note: string | null;
}) {
  const profile = await requireModule("asistencia");
  const okMinutes = (m: number | null) => m === null || (Number.isInteger(m) && m >= 0 && m < 1440);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !okMinutes(input.arrival) || !okMinutes(input.departure)) {
    throw new Error("Datos inválidos");
  }
  await attendance.setResolution(input, profile.id);
  await dispatchNotices().catch(() => undefined);
}

export async function unresolveAttendanceDayAction(employeeId: string, date: string) {
  await requireModule("asistencia");
  await attendance.deleteResolution(employeeId, date);
  await dispatchNotices().catch(() => undefined);
}

/** Empleados activos para la asistencia sin Planilla (sin salarios). */
export async function getAttendanceRosterAction() {
  await requireModule("asistencia");
  return attendance.getAttendanceRoster();
}

export async function importPunchesAction(punches: RawPunch[]) {
  const profile = await requireModule("planilla", "asistencia");
  return attendance.importPunches(punches, profile.id);
}

/** Vincula un nombre de las ponchadas a un empleado (null = no es empleado, se ignora). */
export async function linkAttendanceNameAction(name: string, employeeId: string | null) {
  const profile = await requireModule("planilla", "asistencia");
  await attendance.setNameLink(foldName(name), employeeId, profile.id);
}

// ── Reportes (solo lectura; igual verifican admin) ─────────────────────

export async function getAttendanceSummaryAction(year: number) {
  await requireModule("planilla");
  return payroll.getAttendanceSummary(year);
}

export async function getAuditoriaDataAction(year: number) {
  await requireModule("planilla");
  return payroll.getAuditoriaData(year);
}

export async function getEmployeeAnnualDetailAction(employeeId: string, year: number, projectFuture = false) {
  await requireModule("planilla");
  return payroll.getEmployeeAnnualDetail(employeeId, year, projectFuture);
}

// ── Ledger genérico ───────────────────────────────────────────────────

/** Todo lo que necesita el Dashboard en UNA sola llamada (antes eran
 *  varias, y Next las atiende una detrás de otra). */
export async function getPlanillaOverviewAction(year: number) {
  await requireModule("planilla");
  return payroll.getPlanillaOverview(year);
}

// OJO: los préstamos e InDrive tampoco llaman a `revalidatePath` (misma razón
// que arriba: obligaba a Next a re-renderizar toda la página tras cada clic).
// La ventana del empleado lleva su propia lista en pantalla y avisa a Registro
// para que se vuelva a leer.

// ── Préstamos / adelantos / herramientas / daños ──────────────────────

export async function getLoansAction(employeeId: string) {
  await requireModule("planilla");
  return payroll.getLoansForEmployee(employeeId);
}

type LoanInput = {
  employeeId: string;
  category: LoanCategory;
  principalCents: number;
  paymentMethod?: LoanPaymentMethod;
  requestDate: string;
  numInstallments: number;
  startPeriod?: { year: number; month: number; half: 1 | 2 };
  installmentAmountsCents?: number[];
  interest?: { mode: "monthly_pct" | "total_pct" | "fixed"; ratePct?: number | null; fixedCents?: number | null } | null;
  notes?: string | null;
};

/** Resultado "esperable" de un guardado: en producción Next oculta el mensaje
 *  de un error lanzado desde una acción, así que los fallos previsibles
 *  (migración pendiente, cuotas que no suman, préstamo con cuotas pagadas…)
 *  se devuelven como dato para poder mostrarlos tal cual. */
export type SaveResult = { ok: true } | { ok: false; error: string; migrationPending?: boolean };

function toSaveError(err: unknown): SaveResult {
  const message = err instanceof Error ? err.message : "Error";
  const migrationPending =
    message.includes("payroll_loans_category_check") ||
    message.includes("payroll_ledger_entries_category_check") ||
    message.includes("interest_");
  return { ok: false, error: message, migrationPending };
}

export async function createLoanAction(input: LoanInput): Promise<SaveResult> {
  await requireModule("planilla");
  try {
    await payroll.createLoan(input);
    await dispatchNotices().catch(() => undefined);
    return { ok: true };
  } catch (err) {
    console.error("createLoanAction", err);
    return toSaveError(err);
  }
}

/** Edita un préstamo (monto, cuotas, esquema, inicio) — solo si no tiene
 *  cuotas pagadas. */
export async function replaceLoanAction(loanId: string, input: LoanInput): Promise<SaveResult> {
  await requireModule("planilla");
  try {
    await payroll.replaceLoan(loanId, input);
    return { ok: true };
  } catch (err) {
    console.error("replaceLoanAction", err);
    return toSaveError(err);
  }
}

export async function cancelLoanAction(loanId: string) {
  await requireModule("planilla");
  await payroll.cancelLoan(loanId);
}

export async function deleteLoanAction(loanId: string) {
  await requireModule("planilla");
  await payroll.deleteLoan(loanId);
}

/** Edita una cuota pendiente (no pagada) de un préstamo — el resto del
 *  calendario se reacomoda solo (`reflowLoanInstallment`). */
export async function reflowLoanInstallmentAction(input: {
  loanId: string;
  employeeId: string;
  ledgerEntryId: string;
  newAmountCents: number;
  mode?: "extend" | "spread";
}) {
  await requireModule("planilla");
  await payroll.reflowLoanInstallment(input);
}

export async function moveLoanInstallmentAction(input: {
  loanId: string;
  ledgerEntryId: string;
  period: { year: number; month: number; half: 1 | 2 };
}) {
  await requireModule("planilla");
  await payroll.moveLoanInstallment(input);
}

export async function getLoansOverviewAction() {
  await requireModule("planilla");
  return payroll.getLoansOverview();
}

// ── Sueldo / aumentos ─────────────────────────────────────────────────

export async function getSalaryChangesAction(employeeId: string) {
  await requireModule("planilla");
  return salary.getSalaryChanges(employeeId);
}

export async function registerSalaryChangeAction(input: {
  employeeId: string;
  monthlySalaryCents: number;
  benefitsBaseSalaryCents?: number | null;
  effectiveYear: number;
  effectiveMonth: number;
  effectiveHalf: 1 | 2;
  notes?: string | null;
}) {
  await requireModule("planilla");
  const change = await salary.registerSalaryChange(input);
  revalidatePlanilla();
  return change;
}

// ── Posiciones (catálogo editable) ─────────────────────────────────────

export async function getPayrollPositionsAction() {
  await requireModule("planilla");
  return positions.getPayrollPositions();
}

export async function createPayrollPositionAction(name: string) {
  await requireModule("planilla");
  const position = await positions.createPayrollPosition(name);
  revalidatePlanilla();
  return position;
}

export async function updatePayrollPositionAction(id: string, input: { name?: string; active?: boolean }) {
  await requireModule("planilla");
  await positions.updatePayrollPosition(id, input);
  revalidatePlanilla();
}

// ── Borrar empleado (irreversible; la UI confirma antes) ──────────────

export async function deleteEmployeeAction(id: string) {
  await requireModule("planilla");
  await employees.deletePayrollEmployee(id);
  revalidatePlanilla();
}

// ── Vacaciones (por días) ──
// Sin revalidatePath (misma razón que Registro): la ficha y la quincena vuelven a pedir sus datos.

export async function getVacationSummaryAction(employeeId: string) {
  await requireModule("planilla");
  return vacations.getVacationSummary(employeeId);
}

/** Cuántos días y cuánto vale una vacación, antes de guardarla. */
export async function previewLeaveAction(employeeId: string, fromDate: string, toDate: string, payoutDays?: number) {
  await requireModule("planilla");
  if (payoutDays) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !Number.isInteger(payoutDays) || payoutDays < 1 || payoutDays > 30) return [];
    return vacations.previewLeave(employeeId, fromDate, fromDate, payoutDays);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate) || toDate < fromDate) return [];
  return vacations.previewLeave(employeeId, fromDate, toDate);
}

export async function createLeaveAction(input: { employeeId: string; fromDate: string; toDate: string; inOpening: boolean; paidUpfront: boolean; payoutDays?: number; notes: string | null }): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireModule("planilla");
  try {
    await vacations.createLeave({ ...input, notes: input.notes?.trim() || null });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar." };
  }
}

export async function deleteLeaveAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireModule("planilla");
  try {
    await vacations.deleteLeave(id);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo borrar." };
  }
}
