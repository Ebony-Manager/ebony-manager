// Ventas: Clientes y Seguimiento de cotizaciones.

export const CLIENT_KINDS = ["arquitecto", "cliente"] as const;
/** arquitecto = arquitecto/diseñador (trae el trabajo); cliente = cliente final. */
export type ClientKind = (typeof CLIENT_KINDS)[number];

/** Una persona de la firma (arquitecta, diseñadora, asistente…). */
export interface ClientContact {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
}

export interface Client {
  id: string;
  name: string;
  kind: ClientKind;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  company: string | null;
  notes: string | null;
  active: boolean;
  /** Las personas de la firma (sobre todo arquitectos/diseñadores). */
  contacts: ClientContact[];
}

export const STAGES = ["por_cotizar", "cotizando", "enviada", "aprobada", "perdida"] as const;
export type Stage = (typeof STAGES)[number];
/** Las que siguen abiertas (se trabajan). */
export const OPEN_STAGES: readonly Stage[] = ["por_cotizar", "cotizando", "enviada"];

export const LOST_REASONS = ["precio", "tiempo", "otro_proveedor", "sin_respuesta", "otro"] as const;
export type LostReason = (typeof LOST_REASONS)[number];

/** Una cotización del cotizador enlazada a la oportunidad. */
export interface LinkedQuote {
  id: string;
  number: string;
  quoteDate: string;
  status: string;
  total: number;
  updatedAt: string;
}

export interface Opportunity {
  id: string;
  title: string;
  designerId: string | null;
  /** Con cuál persona de la firma se lleva (opcional). */
  designerContactId: string | null;
  clientId: string | null;
  /** Barrio o zona (no entra en el nombre del proyecto). */
  location: string | null;
  /** Edificio o casa. */
  building: string | null;
  /** Apartamento: solo número y letra ("19C"). */
  unit: string | null;
  stage: Stage;
  lostReason: LostReason | null;
  lostNote: string | null;
  receivedOn: string;
  dueOn: string | null;
  nextFollowUp: string | null;
  stageChangedAt: string;
  sentOn: string | null;
  closedOn: string | null;
  ownerId: string | null;
  ownerName: string | null;
  /** Diseñadoras de Ebony asignadas (ids de Personal); pasan al proyecto al aprobarla. */
  designerEmployeeIds: string[];
  /** Escrito a mano (si no hay cotización en la app). */
  amount: number | null;
  projectId: string | null;
  driveFolderId: string | null;
  driveFolderUrl: string | null;
  notes: string | null;
  createdAt: string;
  /** Del cotizador, la más reciente primero (la vigente). */
  quotes: LinkedQuote[];
}

export interface OpportunityNote {
  id: string;
  opportunityId: string;
  body: string;
  createdByName: string | null;
  createdAt: string;
}

export interface SalesPerson {
  id: string;
  name: string;
}

/** Una solicitud de cotización que llegó por correo a ventas@ (la crea la tarea programada de Claude). */
export interface SalesRequest {
  id: string;
  gmailMessageId: string;
  gmailLink: string | null;
  receivedAt: string | null;
  fromName: string | null;
  fromEmail: string | null;
  phone: string | null;
  senderKind: "cliente" | "diseñadora" | "otro";
  /** El estudio de diseño o arquitectura, si escribe una diseñadora. */
  firm: string | null;
  /** Qué quiere cotizar (closet, cocina…). */
  what: string | null;
  location: string | null;
  building: string | null;
  unit: string | null;
  summary: string | null;
  attachments: string | null;
  /** El cliente o la firma del Directorio con ese correo, si ya existe. */
  matchedClientId: string | null;
  /** Los adjuntos del correo, ya guardados en Drive (carpeta «SOLICITUDES POR CORREO»). */
  files: { id: string; name: string }[];
  status: "pendiente" | "formalizada" | "descartada";
  createdAt: string;
}
