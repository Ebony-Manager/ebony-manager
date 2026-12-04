import { REQUIRED_ORDER_FILES, type OrderFileKind } from "@/types/produccion";

/** Lo que bloquea enviar la orden a revisión. */
export type MissingKey = "items" | OrderFileKind | "proveedores" | "herrajes" | "mano_obra";

/**
 * Lo que le falta a una orden para enviarse: al menos un ítem, los 3 documentos, al menos un proveedor (todos con su
 * cotización) y la hoja de mano de obra. El color por definir no bloquea (se exige al autorizar la pintura).
 */
export function orderMissing(o: {
  itemCount: number;
  fileKinds: readonly OrderFileKind[];
  laborCount: number;
  supplierCount: number;
  suppliersWithoutQuote: number;
  /** Tiene herrajes o se marcó «No aplica» (proyecto sin herrajes). */
  hardwareOk: boolean;
}): MissingKey[] {
  const out: MissingKey[] = [];
  if (o.itemCount === 0) out.push("items");
  const have = new Set(o.fileKinds);
  for (const k of REQUIRED_ORDER_FILES) if (!have.has(k)) out.push(k);
  if (o.supplierCount === 0 || o.suppliersWithoutQuote > 0) out.push("proveedores");
  // Herrajes: que no se escape (Carlos, 4 dic). Sin herrajes, se marca «No aplica».
  if (!o.hardwareOk) out.push("herrajes");
  // La mano de obra (y los contratos) está en «Próximamente»: por ahora no es requisito.
  return out;
}

/** Los conteos de proveedores de una orden completa (cada uno con o sin su cotización subida). */
export function supplierCounts(o: { suppliers: readonly { id: string }[]; files: readonly { supplierRowId: string | null }[] }) {
  const quoted = new Set(o.files.map((f) => f.supplierRowId).filter(Boolean));
  return { supplierCount: o.suppliers.length, suppliersWithoutQuote: o.suppliers.filter((s) => !quoted.has(s.id)).length };
}

/** Monto de una línea de mano de obra, en centavos (cantidad × tarifa, redondeado). */
export function laborAmountCents(l: { quantity: number; unitPriceCents: number }): number {
  return Math.round(l.quantity * l.unitPriceCents);
}

/** Total de la mano de obra por tipo de contratista (ebanista, pintor…), en centavos. */
export function laborTotals(lines: readonly { contractorType: string; quantity: number; unitPriceCents: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of lines) out.set(l.contractorType, (out.get(l.contractorType) ?? 0) + laborAmountCents(l));
  return out;
}
