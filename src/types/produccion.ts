import type { OrderReserveUse } from "@/types/reservas";
import type { ItemColorEntry } from "@/types/diseno";
import type { ShopStatus } from "@/lib/produccion/flow";
/** Orden de producción (ver el documento del flujo y la migración 20261124120000_orden_produccion.sql). */

export type OrderStatus = "borrador" | "en_revision" | "por_corregir" | "aprobada" | "pedida" | "recibida" | "en_taller" | ShopStatus | "cancelada";
/** Las etapas en las que la orden todavía está en Diseño (se arma, se revisa o, aprobada, espera las fechas de entrega). */
export const DESIGN_ORDER_STATUSES: readonly OrderStatus[] = ["borrador", "en_revision", "por_corregir", "aprobada"];
/** Las que se pueden editar (la diseñadora la arma o la corrige). */
export const EDITABLE_ORDER_STATUSES: readonly OrderStatus[] = ["borrador", "por_corregir"];

export type OrderFileKind = "hoja_ruta" | "despiece" | "optimizacion" | "cotizacion_proveedor" | "mano_obra_ebanisteria" | "mano_obra_pintura";
/** Los documentos sueltos que la orden necesita para enviarse (las cotizaciones van con cada proveedor). */
export const REQUIRED_ORDER_FILES: readonly OrderFileKind[] = ["hoja_ruta", "despiece", "optimizacion"];
/** Hojas de mano de obra (por ahora un archivo, hasta que la calculadora de metrajes se integre con los contratos). */
export const LABOR_SHEET_KINDS: readonly OrderFileKind[] = ["mano_obra_ebanisteria", "mano_obra_pintura"];
export const ORDER_FILE_KINDS: readonly OrderFileKind[] = [...REQUIRED_ORDER_FILES, "cotizacion_proveedor", ...LABOR_SHEET_KINDS];

/** Qué provee un proveedor de la orden. */
export type SupplyKind = "corte_canteo" | "herrajes" | "vidrio" | "otro";
export const SUPPLY_KINDS: readonly SupplyKind[] = ["corte_canteo", "herrajes", "vidrio", "otro"];

/** Un proveedor de la orden: del Directorio, con el monto de su cotización y (ya aprobada) la fecha de entrega al taller. */
export interface OrderSupplier {
  id: string;
  supplierId: string;
  supplierName: string;
  supplies: SupplyKind;
  suppliesNote: string | null;
  amountCents: number;
  deliveryDate: string | null;
}

export interface SupplierOption {
  id: string;
  name: string;
  /** Rubros del Directorio (madera_laminas, herrajes, vidrios…). */
  rubros: string[];
  /** Veces que se usó en órdenes, por lo que proveyó. */
  uses: Partial<Record<SupplyKind, number>>;
}

/** El rubro del Directorio que corresponde a cada cosa que se provee (para los habituales). */
export const SUPPLY_RUBRO: Record<SupplyKind, string | null> = {
  corte_canteo: "madera_laminas",
  herrajes: "herrajes",
  vidrio: "vidrios",
  otro: null,
};

/** Los habituales para lo que se provee: del rubro o ya usados para eso, los más usados primero. */
export function habitualSuppliers(options: readonly SupplierOption[], supplies: SupplyKind): SupplierOption[] {
  const rubro = SUPPLY_RUBRO[supplies];
  return options
    .filter((o) => (rubro && o.rubros.includes(rubro)) || (o.uses[supplies] ?? 0) > 0)
    .sort((a, b) => (b.uses[supplies] ?? 0) - (a.uses[supplies] ?? 0) || a.name.localeCompare(b.name));
}

export interface OrderFile {
  id: string;
  kind: OrderFileKind;
  driveFileId: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
  /** La cotización de un proveedor de la orden (kind «cotizacion_proveedor»). */
  supplierRowId: string | null;
}

export interface OrderItem {
  itemId: string;
  area: string;
  name: string;
  kind: string;
  /** null = por definir. */
  color: string | null;
  /** Lleva pintura (del ítem): sin pintura no se le pide color. */
  needsPaint: boolean;
  /** Los colores del ítem, con dónde va cada uno (se eligen en el ítem o aquí; mandan sobre `color`). */
  itemColors: ItemColorEntry[];
  /** Hoja de medidas y presentación aprobada del ítem (vienen solas). */
  files: { driveFileId: string; name: string; kind: "medidas" | "aprobada" }[];
}

export interface LaborLine {
  id: string;
  itemId: string | null;
  rateId: string | null;
  contractorType: string;
  fase: string | null;
  unidad: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface HardwareLine {
  id: string;
  source: "inventario" | "especial";
  inventoryItemId: string | null;
  /** La variante del inventario (medida, acabado…). */
  variantId: string | null;
  /** Cuánto apartó Almacén (del inventario). */
  reservedQty: number;
  /** Compra especial: a quién se le compra (la solicitud de compra nace con él). */
  supplierId: string | null;
  /** Dónde quedó apartado (gaveta…), si ya se apartó o llegó. */
  locations: string | null;
  /** La solicitud de compra que la cubre (lo especial, o lo que faltó en el inventario). */
  requestStatus: "pendiente" | "pedido" | "recibido" | "cancelado" | null;
  /** Lo especial ya recibido en Apartados. */
  storedQty: number;
  description: string;
  quantity: number;
  unit: string | null;
  notes: string | null;
}

export interface MaterialLine {
  id: string;
  material: string;
  quantity: number;
  unit: string;
  notes: string | null;
}

export interface ProductionOrder {
  id: string;
  projectId: string;
  projectName: string;
  number: number;
  status: OrderStatus;
  statusSince: string;
  reviewNote: string | null;
  /** Código único de la orden en toda la empresa (OP-0001). */
  code: string;
  /** «No aplica»: el proyecto no lleva herrajes (requisito para enviar si no hay ninguno). */
  noHardware: boolean;
  notes: string | null;
  sentAt: string | null;
  /** Quién hizo la orden (la diseñadora): solo ella la vuelve a editar mientras está en revisión. */
  createdBy: string | null;
  createdAt: string;
  items: OrderItem[];
  files: OrderFile[];
  labor: LaborLine[];
  hardware: HardwareLine[];
  materials: MaterialLine[];
  suppliers: OrderSupplier[];
  /** Tableros que la orden usa de las reservas. */
  reserveUses: OrderReserveUse[];
}

export interface OrderSummaryItem {
  id: string;
  name: string;
  needsPaint: boolean;
  /** Los colores del ítem (cuadrito y nombre); vacío = por definir (si lleva pintura). */
  colors: { name: string; hex: string | null }[];
}

/** Resumen para el tablero y la ficha del proyecto. */
export interface OrderSummary {
  id: string;
  projectId: string;
  projectName: string;
  number: number;
  /** Código único de la orden en toda la empresa (OP-0001). */
  code: string;
  status: OrderStatus;
  statusSince: string;
  itemIds: string[];
  fileKinds: OrderFileKind[];
  laborCount: number;
  /** Proveedores y cuántos todavía sin su cotización (para saber qué falta). */
  supplierCount: number;
  suppliersWithoutQuote: number;
  /** Tiene herrajes o se marcó «No aplica». */
  hardwareOk: boolean;
  /** Proveedores con fecha de entrega (ya aprobada). */
  suppliersWithDate: number;
  /** Los ítems con su color, para verlos en la tarjeta. */
  items: OrderSummaryItem[];
  colorsPending: number;
  /** Quien creó la orden (si no se sabe, las diseñadoras del proyecto). */
  designers: string[];
}

export interface LaborRateOption {
  id: string;
  contractorType: string;
  fase: string | null;
  unidad: string;
  descripcion: string;
  precioCents: number;
}

/** Una variante de un artículo del inventario para escoger como herraje (sin costo). */
export interface HardwareVariantOption {
  variantId: string;
  itemId: string;
  name: string;
  variant: string | null;
  unit: string | null;
  category: string | null;
  stock: number;
  /** Foto del artículo (bucket inventory-photos): para escoger sin confundir uno con otro. */
  photoPath: string | null;
}

export interface ColorOption {
  label: string;
  fromProject: boolean;
}
