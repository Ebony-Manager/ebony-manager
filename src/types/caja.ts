/** Caja menuda (ver la migración 20261208120000_caja_menuda.sql). */

export type CashCategory = "gasolina" | "transporte" | "suministros" | "herramienta" | "otro";
export const CASH_CATEGORIES: readonly CashCategory[] = ["gasolina", "transporte", "suministros", "herramienta", "otro"];

export interface CashPhoto {
  id: string;
  name: string;
  mimeType: string | null;
}

export interface CashExpense {
  id: string;
  amountCents: number;
  category: CashCategory;
  description: string;
  projectId: string | null;
  projectName: string | null;
  photos: CashPhoto[];
  spentOn: string;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
}

/** Una reposición cerrada: lo que se contó, la diferencia, lo repuesto y los gastos que cubrió. */
export interface CashReplenishment {
  id: string;
  at: string;
  byName: string | null;
  countedCents: number;
  differenceCents: number;
  differenceLabel: string | null;
  amountCents: number;
  note: string | null;
  expenses: CashExpense[];
}

export interface CashBox {
  id: string;
  name: string;
  holderEmail: string;
  holderName: string | null;
  fundCents: number;
  alertCents: number;
  balanceCents: number;
  /** Gastos del período abierto (desde la última reposición), el más nuevo primero. */
  open: CashExpense[];
  /** Reposiciones anteriores, la más nueva primero. */
  history: CashReplenishment[];
}

/** El gasto que ya usa una foto (para decir cuál es cuando se repite). */
export type CashTwin = Pick<CashExpense, "amountCents" | "description" | "createdAt">;

export interface CashExpenseInput {
  amountCents: number;
  category: CashCategory;
  description: string;
  projectId: string | null;
  photos: CashPhoto[];
  spentOn: string | null;
}
