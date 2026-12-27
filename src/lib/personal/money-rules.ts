import { LOAN_SURCHARGE_PCT, type MoneyRequestType } from "./jotform-money";

/**
 * Quién puede pedir un adelanto o un préstamo, y cuánto (Carlos, 27–28 dic). Puro y probado. Los montos salen del salario
 * o de lo que se le debe a la persona: nunca se le muestran, solo se le dice si lo que pidió pasa o no.
 */
export const MONEY_RULES = {
  /** Meses en la empresa (solo empleados). */
  months: { adelanto: 3, prestamo: 12 },
  /** Cuántos en 12 meses (solo empleados). */
  perYear: { adelanto: 4, prestamo: 1 },
  /** Lo más que se descuenta de una quincena. */
  installmentPct: 15,
  /** En cuántas quincenas se paga un préstamo: de aquí para abajo. */
  maxInstallments: 6,
  /** Contratistas: hasta este % de lo que tienen por cobrar. */
  contractorPct: 50,
  surchargePct: LOAN_SURCHARGE_PCT,
} as const;

export interface MoneyPerson {
  kind: "employee" | "contractor";
  startDate: string | null;
  /** Empleado: su quincena. Contratista: lo que tiene por cobrar hoy. */
  baseCents: number;
  /** Le queda por pagar un adelanto o un préstamo. */
  owes: boolean;
  /** Tiene una solicitud esperando respuesta. */
  waiting: boolean;
  /** Sus adelantos y préstamos (fecha de solicitud). */
  history: { type: MoneyRequestType; date: string }[];
}

/** Una regla y si la persona la cumple. `from`: desde cuándo la cumplirá. `used`: cuántos lleva en 12 meses. */
export interface MoneyCheck {
  rule: "months" | "owes" | "per_year" | "waiting" | "nothing" | "no_date";
  ok: boolean;
  from?: string;
  used?: number;
}

/** «YYYY-MM-DD» + n meses; si el mes no tiene ese día, su último día. */
export function addMonths(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Las reglas de un tipo, una por una, para verlas con check o X. Si todas están bien, puede pedir. */
export function moneyChecks(p: MoneyPerson, type: MoneyRequestType, today: string): MoneyCheck[] {
  const checks: MoneyCheck[] = [];
  if (p.kind === "contractor") checks.push({ rule: "nothing", ok: p.baseCents > 0 });
  else if (!p.startDate) checks.push({ rule: "no_date", ok: false });
  else {
    const from = addMonths(p.startDate, MONEY_RULES.months[type]);
    checks.push({ rule: "months", ok: today >= from, from });
  }
  checks.push({ rule: "owes", ok: !p.owes });
  if (p.kind === "employee") {
    const inYear = p.history.filter((h) => h.type === type && addMonths(h.date, 12) > today).map((h) => h.date).sort();
    const max = MONEY_RULES.perYear[type];
    const ok = inYear.length < max;
    checks.push({ rule: "per_year", ok, used: inYear.length, from: ok ? undefined : addMonths(inYear[inYear.length - max], 12) });
  }
  // Solo se muestra cuando la hay: sin solicitud en espera no es una regla que haga falta leer.
  if (p.waiting) checks.push({ rule: "waiting", ok: false });
  return checks;
}

export const canAsk = (checks: MoneyCheck[]) => checks.every((c) => c.ok);

/** Lo que se descuenta en total: el préstamo lleva siempre el recargo; el adelanto, no. */
export function totalToDeduct(type: MoneyRequestType, amountCents: number, surchargePct: number = MONEY_RULES.surchargePct): number {
  return type === "prestamo" ? amountCents + Math.round((amountCents * surchargePct) / 100) : amountCents;
}

/** Lo más que se le puede descontar en una quincena (empleados). */
export const installmentCapCents = (quincenaCents: number) => Math.floor((quincenaCents * MONEY_RULES.installmentPct) / 100);

/** ¿El monto pasa de lo permitido, o hacen falta más quincenas? null = está bien. */
export function amountProblem(p: MoneyPerson, type: MoneyRequestType, amountCents: number, installments: number): "amount" | "installments" | null {
  if (p.kind === "contractor") return amountCents * 100 > p.baseCents * MONEY_RULES.contractorPct ? "amount" : null;
  const cap = installmentCapCents(p.baseCents);
  const total = totalToDeduct(type, amountCents);
  if (total > cap * (type === "prestamo" ? MONEY_RULES.maxInstallments : 1)) return "amount";
  return total > cap * installments ? "installments" : null;
}

/** La cédula y el celular se comparan sin guiones, espacios ni código de país. */
export const normId = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const normPhone = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-8);
