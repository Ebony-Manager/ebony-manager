import type { CashCategory, CashExpense } from "@/types/caja";

/** Controles contra anotar dos veces el mismo recibo (29 dic: el mismo recibo de gasolina entró por $20 y por $22). */

/** Los archivos que son la misma foto (misma huella md5) que alguna de `ids`, sin contar esas mismas. */
export function photoTwins(files: { id: string; md5: string | null }[], ids: string[]): string[] {
  const mine = new Set(files.filter((f) => ids.includes(f.id)).flatMap((f) => (f.md5 ? [f.md5] : [])));
  return files.filter((f) => !ids.includes(f.id) && f.md5 !== null && mine.has(f.md5)).map((f) => f.id);
}

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** Un gasto ya anotado con el mismo monto y categoría a `days` días o menos: puede ser el mismo (se pregunta, no se bloquea). */
export function similarExpense(expenses: CashExpense[], next: { amountCents: number; category: CashCategory; spentOn: string }, days = 3): CashExpense | null {
  return (
    expenses.find(
      (e) => e.amountCents === next.amountCents && e.category === next.category && Math.abs(dayNumber(e.spentOn) - dayNumber(next.spentOn)) <= days,
    ) ?? null
  );
}
