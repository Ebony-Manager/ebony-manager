import "server-only";

import { createClient } from "@/lib/supabase/server";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { quincenaBaseCentsAt } from "@/lib/planilla/salary-history";
import { allocateDates, allocateLeave, currentPeriodStart, nextCompletion, periodsDetail, type PeriodDetail, quincenaKey, vacationBalance, vacationByQuincena, type VacationDay, type VacationPeriod } from "@/lib/planilla/vacations";
import { getSalaryChanges, toSalaryChanges } from "@/services/payroll-salary";
import { getPayrollEmployee } from "@/services/payroll-employees";
import { upsertEntry } from "@/services/payroll";

/**
 * Vacaciones registradas (del–al) y su efecto en la planilla: en cada quincena que tocan, sus días se restan del
 * sueldo (`vacation_days_cents`) y se pagan como vacación (`vacation_paid_cents`) al valor del período. La
 * cuenta de días está en src/lib/planilla/vacations.ts.
 */

export interface VacationLeave {
  id: string;
  employeeId: string;
  fromDate: string;
  toDate: string;
  inOpening: boolean;
  detail: VacationDay[];
  paidUpfront: boolean;
  /** Días pagados sin salir (liquidados). */
  payout: boolean;
  notes: string | null;
  /** Ya no se puede borrar: alguna de sus quincenas está pagada (o es de antes de la app). */
  locked: boolean;
}

export interface VacationSummary {
  /** Períodos cumplidos con días por gozar (el más viejo primero). */
  periods: VacationPeriod[];
  daysLeft: number;
  centsLeft: number;
  /** Días gozados de más (adelanto). */
  extraDays: number;
  /** Próxima fecha en que cumple 30 días más. */
  nextDue: string | null;
  /** Lo que lleva acumulado del período en curso (todavía no se debe: se vuelve 30 días en `nextDue`). */
  accruing: { since: string; cents: number; days: number } | null;
  /** Cada período cumplido con las vacaciones que gastaron sus días; `extra` = días por adelantado. */
  byPeriod: PeriodDetail[];
  extra: { leaveId: string; days: number }[];
  leaves: VacationLeave[];
}

type Row = { id: string; employee_id: string; from_date: string; to_date: string; in_opening: boolean; detail: unknown; paid_upfront?: boolean; payout?: boolean; notes: string | null };
const mapLeave = (r: Row): VacationLeave => ({
  id: r.id,
  employeeId: r.employee_id,
  fromDate: r.from_date,
  toDate: r.to_date,
  inOpening: r.in_opening,
  detail: Array.isArray(r.detail) ? (r.detail as VacationDay[]) : [],
  paidUpfront: r.paid_upfront ?? true,
  payout: r.payout ?? false,
  notes: r.notes,
  locked: r.in_opening,
});

export async function getLeaves(employeeId: string): Promise<VacationLeave[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vacation_leaves").select("*").eq("employee_id", employeeId).order("from_date");
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapLeave);
}

/** Días de vacación de todos en un rango (Asistencia: no son faltas). */
export async function getVacationDays(from: string, to: string): Promise<{ employeeId: string; date: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vacation_leaves").select("employee_id, from_date, to_date").eq("payout", false).lte("from_date", to).gte("to_date", from);
  if (error) throw new Error(error.message);
  const out: { employeeId: string; date: string }[] = [];
  for (const r of data ?? [])
    for (let t = Date.parse(`${r.from_date}T12:00:00Z`); t <= Date.parse(`${r.to_date}T12:00:00Z`); t += 86_400_000) {
      const d = new Date(t).toISOString().slice(0, 10);
      if (d >= from && d <= to) out.push({ employeeId: r.employee_id, date: d });
    }
  return out;
}

async function setupOf(employeeId: string) {
  const e = await getPayrollEmployee(employeeId);
  if (!e) throw new Error("No se encontró a la persona.");
  return {
    employee: e,
    setup: {
      startDate: e.startDate,
      monthlyCents: e.baseSalaryCents,
      openingDays: e.vacationOpeningDays ?? null,
      openingCents: e.vacationOpeningCents ?? null,
      openingFrom: e.vacationOpeningFrom ?? null,
    },
  };
}

export async function getVacationSummary(employeeId: string): Promise<VacationSummary> {
  const supabase = await createClient();
  const [{ setup }, leaves, { data: entries, error }] = await Promise.all([
    setupOf(employeeId),
    getLeaves(employeeId),
    supabase.from("payroll_entries").select("period_year, period_month, period_half, base_pay_cents, paid").eq("employee_id", employeeId),
  ]);
  if (error) throw new Error(error.message);
  const today = todayInPanama();
  const { periods, extraDays } = vacationBalance(setup, leaves, today);
  const key = (y: number, m: number, h: number) => y * 100 + m + (h === 2 ? 0.5 : 0);
  const paidKeys = new Set((entries ?? []).filter((e) => e.paid).map((e) => `${e.period_year}-${e.period_month}-${e.period_half}`));

  // Lo acumulado del período en curso: 1/11 del sueldo de las quincenas desde que empezó hasta hoy.
  // shortcut: solo el sueldo base (sin extras), igual que el valor por día; si algún día cuentan extras, sumarlas aquí.
  let accruing: VacationSummary["accruing"] = null;
  if (setup.startDate) {
    const since = currentPeriodStart(setup.startDate, setup.openingFrom, today);
    const from = key(Number(since.slice(0, 4)), Number(since.slice(5, 7)), Number(since.slice(8)) <= 15 ? 1 : 2);
    const to = key(Number(today.slice(0, 4)), Number(today.slice(5, 7)), Number(today.slice(8)) <= 15 ? 1 : 2);
    const earned = (entries ?? [])
      .filter((e) => key(e.period_year, e.period_month, e.period_half) >= from && key(e.period_year, e.period_month, e.period_half) <= to)
      .reduce((s, e) => s + e.base_pay_cents, 0);
    const cents = Math.round(earned * 0.0909);
    const day = setup.monthlyCents / 30;
    accruing = { since, cents, days: day > 0 ? Math.round((cents / day) * 10) / 10 : 0 };
  }

  return {
    periods,
    daysLeft: periods.reduce((s, p) => s + p.days, 0),
    centsLeft: periods.reduce((s, p) => s + p.cents, 0),
    extraDays,
    nextDue: setup.startDate ? nextCompletion(setup.startDate, today) : null,
    accruing,
    ...(() => {
      const d = periodsDetail(setup, leaves, today);
      return { byPeriod: d.periods, extra: d.extra };
    })(),
    leaves: leaves.map((l) => ({ ...l, locked: l.locked || l.detail.some((x) => paidKeys.has(quincenaKey(x.d))) })),
  };
}

/** Las quincenas (año, mes, mitad) que tocan unas fechas. */
function quincenasOf(dates: string[]): { year: number; month: number; half: 1 | 2 }[] {
  const keys = new Set(dates.map(quincenaKey));
  return [...keys].map((k) => {
    const [y, m, h] = k.split("-").map(Number);
    return { year: y, month: m, half: h as 1 | 2 };
  });
}

/**
 * Vuelve a escribir los días de vacación de esas quincenas a partir de TODAS las vacaciones de la persona (así borrar
 * o agregar una no deja restos). Una quincena ya pagada no se toca: error.
 */
async function syncQuincenas(employeeId: string, quincenas: { year: number; month: number; half: 1 | 2 }[]): Promise<void> {
  const supabase = await createClient();
  const [leaves, salaryRows] = await Promise.all([getLeaves(employeeId), getSalaryChanges(employeeId)]);
  const changes = toSalaryChanges(salaryRows);
  const byQ = vacationByQuincena(leaves);
  const plan = quincenas.map((q) => ({
    ...q,
    ...(byQ.get(`${q.year}-${q.month}-${q.half}`) ?? { days: 0, cents: 0, paidDays: 0 }),
    base: quincenaBaseCentsAt(changes, q.year, q.month, q.half),
  }));
  // Primero revisar todas: si una ya se pagó y cambiaría, no se escribe nada.
  const { data: rows, error: readErr } = await supabase
    .from("payroll_entries")
    .select("period_year, period_month, period_half, paid, vacation_days, vacation_paid_cents")
    .eq("employee_id", employeeId)
    .eq("paid", true);
  if (readErr) throw new Error(readErr.message);
  for (const q of plan) {
    const r = (rows ?? []).find((x) => x.period_year === q.year && x.period_month === q.month && x.period_half === q.half);
    if (r && (r.vacation_days !== q.days || r.vacation_paid_cents !== q.cents)) throw new Error(`La quincena ${q.half}ª de ${q.month}/${q.year} ya se pagó: no se puede cambiar.`);
  }
  for (const q of plan) {
    const entry = await upsertEntry({ employeeId, periodYear: q.year, periodMonth: q.month, periodHalf: q.half, vacationPaidCents: q.cents });
    const { error } = await supabase
      .from("payroll_entries")
      .update({ vacation_days: Math.min(q.days, 16), vacation_paid_days: q.paidDays, vacation_days_cents: Math.min(q.base, Math.round((q.base * q.days) / 15)) })
      .eq("id", entry.id);
    if (error) throw new Error(error.message);
  }
}

/** Calcula cómo quedaría una vacación (días y valor de cada uno) sin guardarla. */
/** `payoutDays`: días pagados sin salir, en la quincena de `fromDate` (no se usan `toDate` ni las fechas del rango). */
export async function previewLeave(employeeId: string, fromDate: string, toDate: string, payoutDays?: number): Promise<VacationDay[]> {
  const [{ setup }, leaves] = await Promise.all([setupOf(employeeId), getLeaves(employeeId)]);
  const { periods } = vacationBalance(setup, leaves, fromDate > todayInPanama() ? fromDate : todayInPanama());
  const rate = Math.round(setup.monthlyCents / 30);
  return payoutDays ? allocateDates(periods, Array.from({ length: payoutDays }, () => fromDate), rate) : allocateLeave(periods, fromDate, toDate, rate);
}

/**
 * Registra una vacación. `inOpening`: ya está dentro del saldo inicial (de antes de la app): solo historial. Si no,
 * gasta días y la escribe en las quincenas que toca.
 */
export async function createLeave(input: { employeeId: string; fromDate: string; toDate: string; inOpening: boolean; paidUpfront: boolean; payoutDays?: number; notes: string | null }): Promise<void> {
  const payout = !!input.payoutDays;
  if (payout && !(Number.isInteger(input.payoutDays) && input.payoutDays! > 0 && input.payoutDays! <= 30)) throw new Error("Pon cuántos días se pagan (1 a 30).");
  const toDate = payout ? input.fromDate : input.toDate;
  if (toDate < input.fromDate) throw new Error("La fecha final es antes de la inicial.");
  const detail = input.inOpening ? [] : await previewLeave(input.employeeId, input.fromDate, toDate, input.payoutDays);
  if (detail.length > 60) throw new Error("Son demasiados días para una sola vacación.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vacation_leaves")
    .insert({ employee_id: input.employeeId, from_date: input.fromDate, to_date: toDate, in_opening: input.inOpening, paid_upfront: input.paidUpfront, payout, detail: detail as never, notes: input.notes })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (input.inOpening) return;
  try {
    await syncQuincenas(input.employeeId, quincenasOf(detail.map((x) => x.d)));
  } catch (err) {
    // No quedó en la planilla (quincena pagada): se deshace para que no quede a medias.
    await supabase.from("vacation_leaves").delete().eq("id", data.id);
    await syncQuincenas(input.employeeId, quincenasOf(detail.map((x) => x.d))).catch(() => undefined);
    throw err;
  }
}

export async function deleteLeave(id: string): Promise<string> {
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("vacation_leaves").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  const leave = mapLeave(row);
  const quincenas = quincenasOf(leave.detail.map((x) => x.d));
  if (!leave.inOpening) {
    // Antes de borrar: ninguna de sus quincenas puede estar pagada.
    const { data: paid } = await supabase
      .from("payroll_entries")
      .select("period_year, period_month, period_half")
      .eq("employee_id", leave.employeeId)
      .eq("paid", true)
      .gt("vacation_days", 0);
    const hit = (paid ?? []).find((p) => quincenas.some((q) => q.year === p.period_year && q.month === p.period_month && q.half === p.period_half));
    if (hit) throw new Error("Esa vacación ya se pagó en una quincena cerrada: no se puede borrar.");
  }
  const { error: delErr } = await supabase.from("vacation_leaves").delete().eq("id", id);
  if (delErr) throw new Error(delErr.message);
  if (!leave.inOpening) await syncQuincenas(leave.employeeId, quincenas);
  return leave.employeeId;
}
