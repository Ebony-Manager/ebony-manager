import type { MoneyRequestFields } from "@/lib/personal/jotform-money";
import type { Period } from "@/lib/planilla/payroll-period";

/** Una solicitud de adelanto o préstamo, ya aprobada en JotForm, por registrar. */
export interface MoneyRequest extends MoneyRequestFields {
  id: string;
  submissionId: string;
  /** Cuándo llegó (ISO). */
  receivedAt: string;
}

/** Una solicitud hecha en la app: por aprobar (`review` con lo que hace falta para decidir) o por entregar (`review` null). */
export interface AppMoneyRequest {
  id: string;
  kind: "employee" | "contractor";
  type: "adelanto" | "prestamo";
  name: string;
  reason: string;
  /** Día en que la pidió (YYYY-MM-DD). */
  date: string;
  amountCents: number;
  installments: number;
  totalCents: number;
  review: {
    since: string | null;
    owedCents: number;
    /** Adelantos y préstamos en los últimos 12 meses. */
    yearCount: number;
    /** Empleado: su quincena. Contratista: lo que tiene por cobrar. */
    baseCents: number;
    meetsRules: boolean;
    start: Period;
  } | null;
}
