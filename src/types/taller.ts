/** Taller · Trabajos (ver TALLER-PLAN.md). Tipos: corte de CNC y muestra de pintura. */

export type WorkOrderKind = "cnc" | "muestra";
export type WorkOrderStatus = "por_hacer" | "en_proceso" | "listo" | "cancelado";

export const WORK_ORDER_STATUSES: readonly WorkOrderStatus[] = ["por_hacer", "en_proceso", "listo", "cancelado"];

export interface WorkOrderFile {
  id: string;
  driveFileId: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
  /** Muestra a la que pertenece (fotos de referencia o del resultado); null = archivo del trabajo. */
  sampleId: string | null;
  role: "archivo" | "referencia" | "resultado";
}

export type PaintSampleKind = "sherwin_williams" | "benjamin_moore" | "chapilla" | "otro" | "igualar";
export const PAINT_SAMPLE_KINDS: readonly PaintSampleKind[] = ["sherwin_williams", "benjamin_moore", "igualar", "chapilla", "otro"];
/** Igualar una pieza que trajo el cliente: no hay paleta, así que el nombre se inventa al pedirla y lleva foto de la pieza. */
export const isMatchSample = (k: PaintSampleKind) => k === "igualar";
/** Las de paleta piden el código oficial del proveedor para quedar listas. */
export const needsOfficialCode = (k: PaintSampleKind) => k === "sherwin_williams" || k === "benjamin_moore";
/** Lleva código para quedar lista: las de paleta (el oficial) y las de igualar (el que dio la tienda al sacar el color). */
export const needsColorCode = (k: PaintSampleKind) => needsOfficialCode(k) || isMatchSample(k);

export interface PaintSample {
  id: string;
  name: string;
  kind: PaintSampleKind;
  veneerTypeId: string | null;
  officialCode: string | null;
  sortOrder: number;
  /** Cada muestra tiene su estado: la solicitud pasa sola a lista cuando lo están todas. */
  status: "por_hacer" | "listo";
  doneAt: string | null;
  /** Cómo se ve en pantalla (aprox.): de la paleta al pedirla o de la foto terminada. */
  hex: string | null;
}

export interface VeneerType {
  id: string;
  name: string;
  active: boolean;
}

/** Un pintor (contratista) para las muestras: nombre, foto y su lugar en el turno. */
export interface TallerPainter {
  contractorId: string;
  name: string;
  photoPath: string | null;
  hasEmail: boolean;
  inTurn: boolean;
  /** 1 = le toca la próxima muestra; null = no está en el turno. */
  turnRank: number | null;
}

export interface WorkOrder {
  id: string;
  kind: WorkOrderKind;
  title: string;
  /** null = trabajo interno del taller. */
  projectId: string | null;
  projectName: string | null;
  /** Responsable de Personal (CNC). */
  assigneeId: string | null;
  /** Responsable contratista (pintor de muestras). */
  assigneeContractorId: string | null;
  requestedBy: string | null;
  status: WorkOrderStatus;
  dueDate: string | null;
  startedAt: string | null;
  doneAt: string | null;
  notes: string | null;
  createdAt: string;
  files: WorkOrderFile[];
  /** Solo muestras de pintura. */
  samples: PaintSample[];
}

/** Una persona de Personal que se puede asignar (nombre, cargo y foto; sin sueldos). */
export interface TallerPerson {
  employeeId: string;
  name: string;
  position: string | null;
  photoPath: string | null;
  /** Su usuario de la app (null si todavía no tiene acceso: no le llegan avisos). */
  userId: string | null;
}

export interface TallerProject {
  id: string;
  name: string;
  active: boolean;
}

export interface WorkOrderEvent {
  id: number;
  kind: "creado" | "estado" | "editado" | "responsable" | "archivo_agregado" | "archivo_borrado";
  actorId: string | null;
  /** Nombre de quien lo hizo (empleado o contratista con usuario, p. ej. el pintor). */
  actorName: string | null;
  fromStatus: WorkOrderStatus | null;
  toStatus: WorkOrderStatus | null;
  detail: string | null;
  createdAt: string;
}

export interface TallerData {
  orders: WorkOrder[];
  people: TallerPerson[];
  projects: TallerProject[];
  /** La persona de Personal de quien tiene la sesión (para «Asignados a mí»). */
  meEmployeeId: string | null;
  /** Su ficha de contratista, si es un contratista con acceso (un pintor ve sus muestras). */
  meContractorId: string | null;
  meUserId: string;
  painters: TallerPainter[];
  veneers: VeneerType[];
  /** Un trabajo viejo abierto por enlace (ej. desde el historial de colores) que ya no está en el tablero. */
  extraOrders: WorkOrder[];
  /** Admin: ve el atajo a la configuración de formularios. */
  isAdmin: boolean;
  /** Categorías de Taller que ve (null = todas). Limitado: solo ve lo suyo y solo mueve lo que tiene asignado. */
  myKinds: WorkOrderKind[] | null;
  /** Las pestañas de Taller que ve (Trabajos, Recepción, Colores). */
  tabs: ("trabajos" | "recepcion" | "colores")[];
}

/** Quién puede mover un trabajo: sin límite de categoría, todos; con límite, lo asignado a él o lo que pidió. */
export function canActOnWorkOrder(
  o: Pick<WorkOrder, "kind" | "requestedBy" | "assigneeId" | "assigneeContractorId">,
  me: { userId: string; employeeId: string | null; contractorId: string | null; kinds: WorkOrderKind[] | null; isAdmin: boolean },
): boolean {
  if (me.isAdmin || me.kinds === null || o.requestedBy === me.userId) return true;
  if (!me.kinds.includes(o.kind)) return false;
  return (!!me.employeeId && o.assigneeId === me.employeeId) || (!!me.contractorId && o.assigneeContractorId === me.contractorId);
}

/** Hasta este tamaño un archivo se descarga a través de la app (límite del servidor). Los DXF pesan ~80–180 KB. */
export const WORK_ORDER_FILE_MAX = 4 * 1024 * 1024;

/** Un color del catálogo oficial (la lista del proveedor de pintura). */
export interface PaintColor {
  code: string;
  name: string;
  /** Código de paleta (SW 7029, BM 1465, NCS S 0300-N…), si es de paleta. */
  paletteCode: string | null;
  /** Producto: PU 20 gloss, Metalizado multiusos… */
  line: string | null;
  /** Cómo se ve en pantalla (aprox.). */
  hex: string | null;
}

/** Un uso de un color: del historial viejo (Google Sheet) o el color de un ítem de Diseño. */
export interface PaintColorUse {
  code: string | null;
  colorName: string;
  projectId: string | null;
  projectName: string | null;
  piece: string | null;
  usedOn: string | null;
  source: "historial" | "item";
}
