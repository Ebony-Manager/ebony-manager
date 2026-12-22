/** Reservas de material (ver la migración 20261203120000_reservas_material.sql). */

export const THICKNESSES_MM = [3, 6, 7, 9, 12, 15, 16, 18, 19, 25, 36] as const;

export interface ReserveLineUse {
  orderId: string;
  orderNumber: number;
  orderCode: string;
  projectName: string;
  quantity: number;
}

export interface ReserveLine {
  id: string;
  board: string;
  thicknessMm: number;
  quantity: number;
  unitCostCents: number;
  /** Lo usado en órdenes y lo que queda. */
  used: number;
  remaining: number;
  uses: ReserveLineUse[];
}

export interface MaterialReserve {
  id: string;
  supplierId: string;
  supplierName: string;
  reservedOn: string;
  /** Hasta cuándo la guarda el proveedor sin cobrar almacenaje; null = no vence. */
  expiresOn: string | null;
  reference: string | null;
  notes: string | null;
  projects: { id: string; name: string }[];
  lines: ReserveLine[];
  createdAt: string;
}

/** Lo que una orden usa de una reserva. */
export interface OrderReserveUse {
  id: string;
  lineId: string;
  reserveId: string;
  supplierId: string;
  supplierName: string;
  reference: string | null;
  board: string;
  thicknessMm: number;
  quantity: number;
  unitCostCents: number;
}

/** Cuánto queda de una reserva (en tableros) y su costo total. */
export function reserveTotals(r: Pick<MaterialReserve, "lines">) {
  return r.lines.reduce(
    (t, l) => ({ quantity: t.quantity + l.quantity, used: t.used + l.used, remaining: t.remaining + l.remaining, costCents: t.costCents + Math.round(l.quantity * l.unitCostCents) }),
    { quantity: 0, used: 0, remaining: 0, costCents: 0 },
  );
}

export const boardLabel = (l: { board: string; thicknessMm: number }) => `${l.board} · ${Number(l.thicknessMm)} mm`;
