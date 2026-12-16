/**
 * Vacaciones por días (lo que Ebony maneja de verdad): cada año, en la misma fecha (ingreso + 11 meses), la persona
 * cumple un período de 30 días, que vale lo que ganaba ese día (sueldo/30 por día). Se gozan cuando sale: cada
 * vacación registrada gasta días del período más viejo primero y, en la planilla, cada quincena paga sus propios días.
 *
 * El saldo traído de antes de la app (los días que quedaban al 15-dic-2026) es el primer período, con su propio valor
 * por día (Karina: los de dic-2025 a $1,000 aunque hoy gane $1,200).
 */

export const PERIOD_DAYS = 30;

export interface VacationPeriod {
  /** Fecha en que se cumplió (YYYY-MM-DD). */
  due: string;
  days: number;
  /** Valor de un día (centavos). */
  dayCents: number;
  /** Lo que valen los días que quedan: el último día se lleva el centavo del redondeo, así el período cuadra exacto. */
  cents: number;
}

export interface VacationDay {
  /** Fecha del día de vacación. */
  d: string;
  /** Lo que se paga por ese día (centavos). */
  c: number;
}

export interface VacationLeaveLike {
  fromDate: string;
  toDate: string;
  /** Ya descontada del saldo inicial: solo historial, no gasta días ni toca la planilla. */
  inOpening: boolean;
  detail: VacationDay[];
  /** Se paga todo en la quincena en que empieza (antes de salir); si no, cada quincena paga sus días. */
  paidUpfront?: boolean;
  /** Días pagados sin salir (se liquidan): no salen del sueldo, solo se pagan. */
  payout?: boolean;
}

const addMonths = (iso: string, months: number): string => {
  const [y, m, d] = iso.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

/** Fechas en que cumple período: ingreso + 11 meses, y cada año desde ahí; las que caen después de `after` y hasta `until`. */
export function completionDates(startDate: string, after: string | null, until: string): string[] {
  const out: string[] = [];
  for (let i = 0; ; i++) {
    const d = addMonths(startDate, 11 + 12 * i);
    if (d > until) break;
    if (!after || d > after) out.push(d);
  }
  return out;
}

/** La próxima fecha en que cumple, después de `today`. */
export function nextCompletion(startDate: string, today: string): string {
  for (let i = 0; ; i++) {
    const d = addMonths(startDate, 11 + 12 * i);
    if (d > today) return d;
  }
}

/**
 * Desde cuándo corre el período en curso: el día después del último período cumplido (o del saldo inicial), o el
 * ingreso si todavía no cumple el primero.
 */
export function currentPeriodStart(startDate: string, openingFrom: string | null, today: string): string {
  const done = [...completionDates(startDate, null, today), ...(openingFrom ? [openingFrom] : [])].sort();
  const last = done[done.length - 1];
  return last ? new Date(Date.parse(`${last}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : startDate;
}

/** Los días de un rango, inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T12:00:00Z`); t <= Date.parse(`${to}T12:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export interface VacationSetup {
  startDate: string | null;
  /** Sueldo mensual de hoy (para los períodos que se cumplen dentro de la app). */
  monthlyCents: number;
  openingDays: number | null;
  openingCents: number | null;
  /** Fecha del último período incluido en el saldo inicial. */
  openingFrom: string | null;
}

/**
 * Los períodos cumplidos con los días que les quedan, después de gastar las vacaciones registradas (la más vieja
 * primero). `extraDays` = días gozados de más (adelanto, se pagan al valor de hoy).
 */
export function vacationBalance(setup: VacationSetup, leaves: readonly VacationLeaveLike[], today: string): { periods: VacationPeriod[]; extraDays: number } {
  const periods: VacationPeriod[] = [];
  if (setup.openingFrom && setup.openingDays && setup.openingCents != null)
    periods.push({ due: setup.openingFrom, days: setup.openingDays, dayCents: Math.round(setup.openingCents / setup.openingDays), cents: setup.openingCents });
  if (setup.startDate)
    for (const due of completionDates(setup.startDate, setup.openingFrom, today)) periods.push({ due, days: PERIOD_DAYS, dayCents: Math.round(setup.monthlyCents / PERIOD_DAYS), cents: setup.monthlyCents });
  let used = leaves.filter((l) => !l.inOpening).reduce((s, l) => s + l.detail.length, 0);
  for (const p of periods) {
    const take = Math.min(p.days, used);
    p.cents = p.days === take ? 0 : p.cents - take * p.dayCents;
    p.days -= take;
    used -= take;
  }
  return { periods: periods.filter((p) => p.days > 0), extraDays: used };
}

export interface PeriodDetail {
  /** Cuándo se cumplió (los días se gozan desde aquí hasta el siguiente). */
  due: string;
  daysLeft: number;
  centsLeft: number;
  /** Las vacaciones que gastaron días de este período, y cuántos. */
  uses: { leaveId: string; days: number }[];
}

/**
 * Cada período cumplido con las vacaciones que gastaron sus días (la más vieja primero, como `vacationBalance`): lo de
 * antes de la app va al saldo inicial; una vacación que cruza dos períodos sale en los dos con su parte. `extra` son
 * los días gozados por adelantado (de ningún período cumplido todavía).
 */
export function periodsDetail(setup: VacationSetup, leaves: readonly (VacationLeaveLike & { id: string })[], today: string): { periods: PeriodDetail[]; extra: { leaveId: string; days: number }[] } {
  const { periods: left } = vacationBalance(setup, leaves, today);
  const all: PeriodDetail[] = [];
  if (setup.openingFrom && setup.openingDays) all.push({ due: setup.openingFrom, daysLeft: 0, centsLeft: 0, uses: [] });
  if (setup.startDate) for (const due of completionDates(setup.startDate, setup.openingFrom, today)) all.push({ due, daysLeft: 0, centsLeft: 0, uses: [] });
  for (const p of all) {
    const l = left.find((x) => x.due === p.due);
    p.daysLeft = l?.days ?? 0;
    p.centsLeft = l?.cents ?? 0;
  }
  const opening = setup.openingFrom ? all.find((p) => p.due === setup.openingFrom) : undefined;
  const pool = all.map((p) => ({ p, days: p === opening ? setup.openingDays ?? 0 : PERIOD_DAYS }));
  const extra: { leaveId: string; days: number }[] = [];
  for (const l of [...leaves].sort((x, y) => x.fromDate.localeCompare(y.fromDate))) {
    if (l.inOpening) {
      const n = daysBetween(l.fromDate, l.toDate).length;
      (opening ? opening.uses : extra).push({ leaveId: l.id, days: n });
      continue;
    }
    let need = l.detail.length;
    for (const slot of pool) {
      if (need === 0) break;
      const take = Math.min(slot.days, need);
      if (take === 0) continue;
      slot.days -= take;
      need -= take;
      slot.p.uses.push({ leaveId: l.id, days: take });
    }
    if (need > 0) extra.push({ leaveId: l.id, days: need });
  }
  return { periods: all, extra };
}

/** Lo que vale cada día de una vacación nueva, gastando los períodos que quedan (el más viejo primero). */
export function allocateLeave(available: readonly VacationPeriod[], from: string, to: string, todayDayCents: number): VacationDay[] {
  return allocateDates(available, daysBetween(from, to), todayDayCents);
}

/** Como `allocateLeave`, para unas fechas dadas (días pagados sin salir: la misma fecha repetida, una por día). */
export function allocateDates(available: readonly VacationPeriod[], dates: readonly string[], todayDayCents: number): VacationDay[] {
  const pool = available.map((p) => ({ ...p }));
  return dates.map((d) => {
    const p = pool.find((x) => x.days > 0);
    if (!p) return { d, c: todayDayCents };
    const c = p.days === 1 ? p.cents : p.dayCents;
    p.days -= 1;
    p.cents -= c;
    return { d, c };
  });
}

/** La quincena de una fecha: «2026-12-2». */
export const quincenaKey = (d: string) => `${Number(d.slice(0, 4))}-${Number(d.slice(5, 7))}-${Number(d.slice(8)) <= 15 ? 1 : 2}`;

/**
 * Por quincena: cuántos días de vacación tiene (se restan del sueldo de esa quincena) y cuánto se paga de vacación en
 * ella (todo en la primera si se paga por adelantado). Lo de antes de la app no cuenta.
 */
export function vacationByQuincena(leaves: readonly VacationLeaveLike[]): Map<string, { days: number; cents: number; paidDays: number }> {
  const out = new Map<string, { days: number; cents: number; paidDays: number }>();
  const at = (k: string) => out.get(k) ?? out.set(k, { days: 0, cents: 0, paidDays: 0 }).get(k)!;
  for (const l of leaves) {
    if (l.inOpening || l.detail.length === 0) continue;
    const first = quincenaKey(l.detail[0].d);
    for (const x of l.detail) {
      if (!l.payout) at(quincenaKey(x.d)).days += 1;
      const pay = at(l.paidUpfront ? first : quincenaKey(x.d));
      pay.cents += x.c;
      pay.paidDays += 1;
    }
  }
  return out;
}

/** Los días de vacación (y su valor) que caen en una quincena. */
export function inQuincena(detail: readonly VacationDay[], from: string, to: string): { days: number; cents: number } {
  const hit = detail.filter((x) => x.d >= from && x.d <= to);
  return { days: hit.length, cents: hit.reduce((s, x) => s + x.c, 0) };
}
