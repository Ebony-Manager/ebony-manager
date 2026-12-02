import type { ItemFeature } from "@/lib/diseno/features";
/** Diseño · ítems de cada proyecto y sus etapas (ver el documento del flujo y TALLER-PLAN.md). */

export type ItemStage = "por_medir" | "en_diseno" | "aprobado" | "en_produccion";
/** Las etapas de diseño (en_produccion la pone la orden de producción). */
export const DESIGN_STAGES: readonly ItemStage[] = ["por_medir", "en_diseno", "aprobado"];
export const ITEM_STAGES: readonly ItemStage[] = [...DESIGN_STAGES, "en_produccion"];

export type ItemFileKind = "medidas" | "foto" | "presentacion" | "aprobada";

/** Días en la misma etapa a partir de los cuales el ítem se marca atrasado (Carlos, 21 nov). */
export const STAGE_LATE_DAYS = 7;

export interface ItemFile {
  id: string;
  kind: ItemFileKind;
  round: number;
  driveFileId: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
}

/** Un color de pintura: nombre, código en su formato y tipo (ver lib/colores/codes.ts). */
export interface ItemColor {
  name: string;
  code: string | null;
  family: string | null;
  /** La muestra de pintura de la que sale (las del proyecto se escogen primero); null = escogido o escrito a mano. */
  sampleId?: string | null;
}

/** Un color del ítem: dónde va (null = todo el mueble) y, si salió de una muestra aprobada, esa muestra. */
export interface ItemColorEntry extends ItemColor {
  id: string;
  location: string | null;
  /** Cómo se ve en pantalla (aprox.), de la muestra o del catálogo. */
  hex: string | null;
}

/** Una muestra de pintura del proyecto, para escoger el color de un ítem. */
export interface ProjectColorSample {
  id: string;
  name: string;
  family: string;
  /** Código oficial; null mientras el pintor no la marque lista (llega solo al ítem). */
  code: string | null;
  /** Estado del trabajo de muestra en el Taller: por_hacer, en_proceso, listo. */
  status: string;
  photoFileId: string | null;
  requestedAt: string;
  /** Cuántos ítems ya la usan. */
  items: number;
  hex: string | null;
}

/** Un color ya usado, para escoger (de otros ítems o de las muestras de pintura). */
export interface KnownColor extends ItemColor {
  projects: number;
  fromSamples: boolean;
  hex: string | null;
}

export interface ProjectItem {
  id: string;
  projectId: string;
  area: string;
  name: string;
  kind: string;
  sortOrder: number;
  stage: ItemStage;
  stageSince: string;
  round: number;
  areaNotReady: boolean;
  /** Lleva pintura: se calcula de la cotización (acabado pintado o poliuretano/lacado); se corrige a mano. */
  needsPaint: boolean;
  /** Los colores del ítem (un mueble puede ser multicolor), cada uno con dónde va. Vacío = por definir. */
  colors: ItemColorEntry[];
  /** Esperando respuesta del cliente (no cuenta como atraso). */
  waitingClient: boolean;
  /** Bloque de trabajo: ítems que se avanzaron juntos (null = solo; en Por medir el bloque es el área). */
  blockId: string | null;
  nextVisit: string | null;
  notes: string | null;
  fromQuote: boolean;
  /** Lo que lleva además de la pintura (LED, vidrio, metal, tapicería, tirador): de la receta y la descripción. */
  features: ItemFeature[];
  /** La diseñadora del ítem (Personal); null = sin asignar. */
  designerId: string | null;
  files: ItemFile[];
}

/** Una diseñadora que se puede asignar (las del proyecto). */
export interface DesignerOption {
  id: string;
  name: string;
  /** Su foto (employee-photos), para el avatar. */
  photoPath?: string | null;
}

export interface ItemEvent {
  id: number;
  kind: "creado" | "etapa" | "archivo" | "editado";
  fromStage: ItemStage | null;
  toStage: ItemStage | null;
  detail: string | null;
  actorId: string | null;
  /** Quién lo hizo (nombre o el usuario de su correo). */
  actorName: string | null;
  createdAt: string;
}

/** Para el tablero de Diseño: el ítem con su proyecto y las diseñadoras del proyecto (para asignar). */
export interface BoardItem extends ProjectItem {
  projectName: string;
  designers: DesignerOption[];
}

/** Hasta este tamaño se sube un archivo de diseño (va directo del navegador a Drive; las presentaciones con renders pesan mucho). */
export const ITEM_FILE_MAX = 200 * 1024 * 1024;
