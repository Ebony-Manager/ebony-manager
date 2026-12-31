import type { AuthorizationFrom, AuthorizationKind } from "@/lib/produccion/flow";
import type { ReceptionOrder, ReceptionPhoto } from "@/types/recepcion";

/** Quien trabaja en una orden: un empleado o un contratista. */
export interface ProductionPerson {
  kind: "employee" | "contractor";
  id: string;
  name: string;
  /** El cargo del empleado; null en un contratista. */
  position: string | null;
  photoPath: string | null;
}

/** Un ítem como estaba al autorizar: sus piezas (solo a pintura), su color y las fotos de su presentación. */
export interface AuthorizedItem {
  itemId: string;
  name: string;
  area: string;
  pieces: number | null;
  colors: string[];
  photos: ReceptionPhoto[];
}

/** El pase a pintura o a embalaje. */
export interface ProductionAuthorization {
  id: string;
  kind: AuthorizationKind;
  fromStatus: AuthorizationFrom;
  items: AuthorizedItem[];
  photos: ReceptionPhoto[];
  /** Los puntos leídos, con el texto de ese momento. */
  checklist: string[];
  finalDate: string | null;
  notes: string | null;
  approvedByName: string | null;
  receivedByName: string | null;
  /** Quien recibe, con su foto (pintor o quien embala). */
  receivedBy: ProductionPerson | null;
  createdAt: string;
}

/** Lo que pasa con la orden después de recibida. Las autorizaciones, de la más vieja a la más nueva. */
export interface ShopState {
  assemblers: ProductionPerson[];
  authorizations: ProductionAuthorization[];
}

export interface BoardOrder extends ReceptionOrder, ShopState {}

/** Lo que hace falta para mover órdenes (solo se trae a quien supervisa). */
export interface SupervisorOptions {
  assemblers: ProductionPerson[];
  painters: ProductionPerson[];
  employees: ProductionPerson[];
  checklists: { pintura: string; embalaje: string };
}

export interface AuthorizationInput {
  items: { itemId: string; pieces: number | null; photos: ReceptionPhoto[] }[];
  photos: ReceptionPhoto[];
  checklist: string[];
  finalDate: string | null;
  notes: string | null;
  /** El pintor (a pintura) o el empleado que recibe (a embalaje). */
  receivedById: string;
}

/** La última autorización de un tipo (si la orden se devolvió y se volvió a pasar, manda la nueva). */
export const lastAuthorization = (list: readonly ProductionAuthorization[], kind: AuthorizationKind) => list.filter((a) => a.kind === kind).at(-1) ?? null;
