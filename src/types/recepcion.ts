import type { SupplyKind } from "@/types/produccion";
import type { OffcutInput } from "@/types/retales";
import type { ItemColorEntry } from "@/types/diseno";
import type { ItemFeature } from "@/lib/diseno/features";
import type { ProductionStatus } from "@/lib/produccion/flow";

/**
 * Recepción de la producción de los proveedores (Taller → Recepción). Ver la migración
 * 20261207120000_recepcion_produccion.sql. Lo que ve quien recibe: sin montos ni cotizaciones.
 */

export type Retales = "si" | "no" | "na";
export const RETALES: readonly Retales[] = ["si", "no", "na"];

export type IssueKind = "falta" | "danada";
export const ISSUE_KINDS: readonly IssueKind[] = ["falta", "danada"];

export type IssueStatus = "abierta" | "reclamada" | "resuelta";

/** Una foto subida a Drive (carpeta de la orden → RECEPCION). */
export interface ReceptionPhoto {
  id: string;
  name: string;
  mimeType: string | null;
}

export interface ReceptionIssue {
  id: string;
  supplierRowId: string;
  kind: IssueKind;
  description: string;
  photos: ReceptionPhoto[];
  status: IssueStatus;
  createdAt: string;
  createdByName: string | null;
  claimedAt: string | null;
  claimedByName: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolutionNote: string | null;
}

export interface Reception {
  complete: boolean;
  retales: Retales;
  note: string | null;
  photos: ReceptionPhoto[];
  receivedAt: string;
  receivedByName: string | null;
}

/** Un proveedor de la orden, como lo ve quien recibe. */
export interface ReceptionDelivery {
  /** Retales anotados al recibir de este proveedor. */
  offcuts: OffcutInput[];
  supplierRowId: string;
  supplierName: string;
  supplies: SupplyKind;
  suppliesNote: string | null;
  deliveryDate: string | null;
  reception: Reception | null;
  issues: ReceptionIssue[];
}

export interface ReceptionDoc {
  id: string;
  kind: "hoja_ruta" | "despiece" | "optimizacion";
  name: string;
  mimeType: string | null;
}

/** Un ítem de la orden con lo que lleva a la vista (pintura y su color, luz, vidrio, metal…): lo acompaña en todo el taller. */
export interface ReceptionItem {
  id: string;
  name: string;
  area: string;
  needsPaint: boolean;
  colors: ItemColorEntry[];
  features: ItemFeature[];
}

export interface ReceptionOrder {
  id: string;
  code: string;
  projectId: string;
  projectName: string;
  designerName: string | null;
  /** Foto de su ficha de Personal (`employee-photos`), si tiene. */
  designerPhotoPath: string | null;
  status: ProductionStatus;
  statusSince: string;
  docs: ReceptionDoc[];
  deliveries: ReceptionDelivery[];
  items: ReceptionItem[];
  /** Colores / materiales de los ítems de la orden: sugerencias al anotar un retal. */
  materials: string[];
}

export interface IssueInput {
  kind: IssueKind;
  description: string;
  photos: ReceptionPhoto[];
}

export interface ReceptionInput {
  complete: boolean;
  retales: Retales;
  note: string | null;
  photos: ReceptionPhoto[];
  /** Problemas nuevos (si no llegó completo). */
  issues: IssueInput[];
  /** Retales nuevos que trajo (si trajo). */
  offcuts: OffcutInput[];
}

/** Estado de una entrega para la etiqueta: por recibir, recibida completa o con problemas abiertos. */
export function deliveryState(d: Pick<ReceptionDelivery, "reception" | "issues">): "por_recibir" | "con_problemas" | "recibida" {
  if (!d.reception) return "por_recibir";
  return d.issues.some((i) => i.status !== "resuelta") ? "con_problemas" : "recibida";
}
