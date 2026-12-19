import type { QuoteTerms } from "@/lib/settings/documents";
/**
 * Tipos de dominio del Cotizador (camelCase) — separados de
 * `src/types/database.ts` igual que en Planilla y Contratistas: el
 * servicio mapea de las filas snake_case a estos, y la capa de cálculo
 * (`src/lib/cotizador/`) trabaja solo con estos.
 *
 * Estructura: Cotización → Ítems (lo que en el Excel era cada hoja
 * repetida: "Sala / Panelado", "Sala / Bar") → Renglones (los del
 * catálogo: módulos, gavetas, revestimientos, subcontratos…).
 *
 * Dinero: los precios unitarios del catálogo traen más de dos decimales
 * (48.4581 por ML) porque salen de la hoja de cálculo; guardarlos en
 * centavos cambiaría los totales respecto al Excel. Por eso acá es
 * `number` en dólares (numeric en Postgres), no centavos enteros.
 */

export type Unit = "m2" | "ml" | "unidad";
export type Finish = "aglomerado" | "blanco" | "pintado" | "chapilla";

/** Cómo se dibuja el renglón en el visor 3D. `none` = no se dibuja. */
export type Shape = "none" | "mod" | "gav" | "tab" | "pta" | "ptaL" | "rev" | "rev2" | "rev55" | "esp" | "vid" | "led";

export const EBONY_CATEGORIES = ["modulos", "gavetas", "tablillas", "puertas", "revestimientos", "accesorios", "libre"] as const;
export const SUB_CATEGORIES = ["espejos", "vidrios", "metales", "tapiceria", "iluminacion"] as const;
export type CatalogCategory = (typeof EBONY_CATEGORIES)[number] | (typeof SUB_CATEGORIES)[number];

export function isSubcontract(category: CatalogCategory): boolean {
  return (SUB_CATEGORIES as readonly string[]).includes(category);
}

export interface CatalogItem {
  id: string;
  code: string;
  category: CatalogCategory;
  finish: Finish | null;
  name: string;
  unit: Unit;
  /** Precio "para cotizar" (costo por unidad, antes de utilidad). */
  price: number;
  shape: Shape;
  active: boolean;
  sortOrder: number;
}

/** Receta de la "HOJA DE CALCULO oficial": cómo se llega al costo. */
export interface Recipe {
  itemId: string;
  sheetKey: string;
  usableM2: number;
  edgeMl: number;
  edgeKey: string;
  /** Pares [m², clave del insumo de pintura]. */
  paint: [number, string][];
  labor: number;
  hardwarePct: number;
  /** La tornillería se calcula sobre material + canteo, o material + pintura. */
  hardwareBase: "edge" | "paint";
  fixed: number;
  fixedLabel: string | null;
  /** m² de la pieza de referencia sobre la que se divide el costo. */
  baseM2: number;
}

export type CostInputKind = "insumo" | "default";
export interface CostInput {
  key: string;
  kind: CostInputKind;
  label: string;
  value: number;
  unit: string;
  sortOrder: number;
}

/** Valores fijos de la empresa con los que nace cada ítem nuevo. */
export interface QuoteDefaults {
  utilPct: number;
  subMarginPct: number;
  wasteSheets: number;
  wastePct: number;
  wasteSheetPrice: number;
  design3d: number;
  extraLabor: number;
  freight: number;
  commissionPct: number;
  ccfPct: number;
  itbmsPct: number;
  deliveryDays: number;
  validDays: number;
}

export type LineMode = "med" | "dir";
export type Wall = "A" | "B";

export interface QuoteLine {
  id: string;
  /** null en un renglón libre o si el ítem del catálogo se borró. */
  itemId: string | null;
  name: string;
  category: CatalogCategory;
  finish: Finish | null;
  unit: Unit;
  shape: Shape;
  /** `med` = ancho × alto × piezas; `dir` = cantidad escrita directo. */
  mode: LineMode;
  width: number;
  height: number;
  pieces: number;
  qty: number;
  unitPrice: number;
  /** true = precio ajustado solo para esta cotización. */
  priceOverridden: boolean;
  /** Ubicación en el dibujo 3D; null = acomodo automático. */
  wall: Wall | null;
  posX: number | null;
  posY: number | null;
  hostLineId: string | null;
  /** Gola de puertas y gavetas: metros lineales y precio por ML (0 = sin gola). */
  golaMl: number;
  golaPrice: number;
}

export type WallShape = "recta" | "L";
export const SECTION_KINDS = ["Revestimiento", "Mueble", "Closet", "Cocina", "Cama", "Otro"] as const;

/** Ítem con receta (renglones, utilidad…) o de precio directo (se escribe el precio de venta). */
export type ItemPriceMode = "recipe" | "direct";

export interface QuoteSection {
  id: string;
  priceMode: ItemPriceMode;
  /** Precio directo: el precio de venta de una unidad, tal cual (total = precio × cantidad). */
  directPrice: number;
  location: string;
  name: string;
  kind: string;
  description: string;
  /** Cuántos iguales (el total del ítem se multiplica). */
  qty: number;
  utilPct: number;
  subMarginPct: number;
  wasteSheets: number;
  wastePct: number;
  wasteSheetPrice: number;
  design3d: number;
  extraLabor: number;
  freight: number;
  /** Descuento de este ítem (lo ve el cliente): en % o en monto del precio del ítem. */
  discountType: DiscountType;
  discountValue: number;
  /** true = este ítem no lleva la comisión de la cotización (ej. algo que la arquitecta no trajo). */
  noCommission: boolean;
  wallShape: WallShape;
  cornerAt: number | null;
  lines: QuoteLine[];
}

export type QuoteStatus = "BORRADOR" | "ENVIADA" | "APROBADA" | "RECHAZADA";
export const QUOTE_STATUSES: QuoteStatus[] = ["BORRADOR", "ENVIADA", "APROBADA", "RECHAZADA"];
export type DiscountType = "pct" | "amount";
/** section: precio por ítem; area: por ítem, agrupado por ubicación con su subtotal; line: por renglón; total: solo el total. */
export type PdfDetail = "section" | "area" | "line" | "total";

export interface Quote {
  id: string;
  number: string;
  clientName: string;
  designerName: string;
  projectName: string;
  quoteDate: string;
  deliveryDays: number;
  status: QuoteStatus;
  lang: "es" | "en";
  pdfDetail: PdfDetail;
  /** Las Condiciones Generales que recibió el cliente (copia al enviarla); null en borrador = las vigentes. */
  terms: QuoteTerms | null;
  discountType: DiscountType;
  discountValue: number;
  /** Comisión de la arquitecta para toda la cotización (va repartida dentro del precio de cada ítem; el cliente no la ve). */
  commissionPct: number;
  /** Recargo de tarjeta (lo cobra el banco; lo asume el cliente). Cubre también la comisión. */
  ccfPct: number;
  itbmsPct: number;
  notes: string;
  sections: QuoteSection[];
  /**
   * De quién es la cotización ("¿Para qué es?"): una oportunidad de
   * Seguimiento (trabajo nuevo), un proyecto (algo más en una obra que ya
   * tenemos) o, sin ninguno de los dos, solo el cliente (reparación, algo
   * rápido). Las personas salen siempre de Clientes; clientName,
   * designerName y projectName son la copia para la lista y la búsqueda.
   */
  opportunityId: string | null;
  projectId: string | null;
  designerId: string | null;
  designerContactId: string | null;
  clientId: string | null;
  /** Días que vale la cotización desde su fecha. */
  validDays: number;
  /** Para avisar si otra persona la guardó mientras tanto. */
  updatedAt: string | null;
  /** Fechas del estado (las pone set_quote_status). */
  sentOn: string | null;
  closedOn: string | null;
  followUpOn: string | null;
}

/** Solo un borrador se edita; enviada, aprobada o rechazada queda bloqueada. */
export const isQuoteLocked = (q: Pick<Quote, "status">) => q.status !== "BORRADOR";

/** Otra cotización de la misma familia (sus versiones o la misma oportunidad). */
export interface QuoteSibling {
  id: string;
  number: string;
  opportunityId: string | null;
  status: QuoteStatus;
  total: number;
  /** El proyecto al que quedó ligada (las aprobadas de una oportunidad). */
  projectId: string | null;
}

/** Lo que devuelve un cambio de estado (para mostrarlo sin recargar). */
export interface QuoteStatusResult {
  status: QuoteStatus;
  sentOn: string | null;
  closedOn: string | null;
  followUpOn: string | null;
  projectId: string | null;
  updatedAt: string;
}

/** Imagen de referencia de un ítem (pantallazo de SketchUp, plano, referencia o la vista 3D). */
export interface QuoteImage {
  id: string;
  sectionId: string;
  path: string;
  sortOrder: number;
}

/** Hasta cuántas imágenes por ítem. */
export const MAX_ITEM_IMAGES = 3;

export type QuoteOwnerKind = "opportunity" | "project" | "client";
export function quoteOwnerKind(q: Pick<Quote, "opportunityId" | "projectId">): QuoteOwnerKind {
  return q.opportunityId ? "opportunity" : q.projectId ? "project" : "client";
}

/** Lo que el editor necesita para elegir el dueño de la cotización. */
export interface QuoteOwnerOptions {
  opportunities: { id: string; title: string; location: string | null; stage: string; designerId: string | null; designerContactId: string | null; clientId: string | null }[];
  projects: { id: string; name: string; status: string; designerId: string | null; clientId: string | null }[];
}

/** Fila de la lista de cotizaciones (sin ítems ni renglones). */
export interface QuoteSummary {
  id: string;
  number: string;
  clientName: string;
  designerName: string;
  projectName: string;
  quoteDate: string;
  status: QuoteStatus;
  total: number;
  updatedAt: string;
  followUpOn: string | null;
  /** De quién es (para mostrarla en la ficha del proyecto o del cliente). */
  opportunityId: string | null;
  projectId: string | null;
  designerId: string | null;
  clientId: string | null;
}

/** La factura de Alegra de una cotización aprobada (ver quote_alegra). */
export interface QuoteAlegra {
  status: "creando" | "creada" | "error";
  invoiceId: string | null;
  invoiceNumber: string | null;
  /** El motivo del error, o un aviso si el total no cuadró. */
  error: string | null;
  updatedAt: string;
}
