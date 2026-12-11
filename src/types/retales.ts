/** Inventario de retales (ver la migración 20261211120000_inventario_retales.sql). Medidas en milímetros. */

export type OffcutStatus = "disponible" | "usado" | "descartado";

export interface OffcutInput {
  material: string;
  thicknessMm: number | null;
  lengthMm: number;
  widthMm: number;
  qty: number;
}

export interface Offcut extends OffcutInput {
  id: string;
  notes: string | null;
  status: OffcutStatus;
  /** De qué orden y proveedor vino (si vino con una orden). */
  orderCode: string | null;
  projectName: string | null;
  supplierName: string | null;
  createdByName: string | null;
  createdAt: string;
  usedProjectName: string | null;
  closedByName: string | null;
  closedAt: string | null;
  closedNote: string | null;
}

/** «2440 × 600 mm · 18 mm» */
export function offcutSize(o: Pick<OffcutInput, "lengthMm" | "widthMm" | "thicknessMm">): string {
  const n = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
  return `${n(o.lengthMm)} × ${n(o.widthMm)} mm${o.thicknessMm ? ` · ${n(o.thicknessMm)} mm` : ""}`;
}
