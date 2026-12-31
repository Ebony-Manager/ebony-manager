import "server-only";

import type { Json } from "@/types/database";
import type { AuthorizationFrom, AuthorizationKind, ProductionStatus } from "@/lib/produccion/flow";
import { adminClient } from "@/lib/notifications/push";
import { createClient } from "@/lib/supabase/server";
import { getReceptionOrders, namesOf, photosJson, photosOf } from "@/services/recepcion";
import { getChecklists } from "@/services/settings";
import type { AuthorizationInput, AuthorizedItem, BoardOrder, ProductionAuthorization, ProductionPerson, ShopState, SupervisorOptions } from "@/types/taller-produccion";

/**
 * Taller → Producción después de recibir: quién arma, las autorizaciones a pintura y a embalaje, y mover la orden de
 * etapa. Igual que la recepción, lee y escribe con la llave de servicio (en Taller no se leen las tablas de la orden);
 * el permiso lo revisa cada acción.
 */

const EMPTY: ShopState = { assemblers: [], authorizations: [] };

type PersonRow = { id: string; name: string; photo_path: string | null };
const employee = (e: PersonRow & { position: string | null }): ProductionPerson => ({ kind: "employee", id: e.id, name: e.name, position: e.position, photoPath: e.photo_path });
const contractor = (c: PersonRow): ProductionPerson => ({ kind: "contractor", id: c.id, name: c.name, position: null, photoPath: c.photo_path });

function itemsOf(j: Json): AuthorizedItem[] {
  if (!Array.isArray(j)) return [];
  return (j as unknown as AuthorizedItem[]).map((i) => ({ ...i, photos: photosOf(i.photos as unknown as Json) }));
}

export async function getShopStates(orderIds: string[]): Promise<Map<string, ShopState>> {
  if (!orderIds.length) return new Map();
  const db = adminClient();
  const [{ data: asm, error: e1 }, { data: auths, error: e2 }] = await Promise.all([
    db.from("production_order_assemblers").select("*").in("order_id", orderIds).order("created_at"),
    db.from("production_authorizations").select("*").in("order_id", orderIds).order("created_at"),
  ]);
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);
  const ids = (list: (string | null)[]) => [...new Set(list.filter((x): x is string => !!x))];
  const employeeIds = ids([...(asm ?? []).map((a) => a.employee_id), ...(auths ?? []).map((a) => a.received_employee_id)]);
  const contractorIds = ids([...(asm ?? []).map((a) => a.contractor_id), ...(auths ?? []).map((a) => a.received_contractor_id)]);
  const [{ data: emps }, { data: cons }, approvers] = await Promise.all([
    employeeIds.length ? db.from("payroll_employees").select("id, name, position, photo_path").in("id", employeeIds) : { data: [] },
    contractorIds.length ? db.from("contractors").select("id, name, photo_path").in("id", contractorIds) : { data: [] },
    namesOf((auths ?? []).map((a) => a.approved_by)),
  ]);
  const people = new Map<string, ProductionPerson>([...(emps ?? []).map((e) => [e.id, employee(e)] as const), ...(cons ?? []).map((c) => [c.id, contractor(c)] as const)]);
  const person = (e: string | null, c: string | null) => people.get(e ?? c ?? "") ?? null;
  return new Map(
    orderIds.map((id) => [
      id,
      {
        assemblers: (asm ?? []).filter((a) => a.order_id === id).flatMap((a) => person(a.employee_id, a.contractor_id) ?? []),
        authorizations: (auths ?? [])
          .filter((a) => a.order_id === id)
          .map(
            (a): ProductionAuthorization => ({
              id: a.id,
              kind: a.kind as AuthorizationKind,
              fromStatus: a.from_status as AuthorizationFrom,
              items: itemsOf(a.items),
              photos: photosOf(a.photos),
              checklist: Array.isArray(a.checklist) ? a.checklist.map(String) : [],
              finalDate: a.final_date,
              notes: a.notes,
              approvedByName: a.approved_by ? (approvers.get(a.approved_by) ?? null) : null,
              receivedByName: person(a.received_employee_id, a.received_contractor_id)?.name ?? null,
              receivedBy: person(a.received_employee_id, a.received_contractor_id),
              createdAt: a.created_at,
            }),
          ),
      },
    ]),
  );
}

/** El tablero de Producción: las órdenes desde que se piden hasta que se instalan. */
export async function getBoardOrders(): Promise<BoardOrder[]> {
  const orders = await getReceptionOrders();
  const states = await getShopStates(orders.map((o) => o.id));
  return orders.map((o) => ({ ...o, ...(states.get(o.id) ?? EMPTY) }));
}

/** Quién puede armar (contratistas ebanistas y empleados), pintar y recibir en embalaje; y los checklists vigentes. */
export async function getSupervisorOptions(): Promise<SupervisorOptions> {
  const db = adminClient();
  const [{ data: emps, error: e1 }, { data: cons, error: e2 }, checklists] = await Promise.all([
    db.from("payroll_employees").select("id, name, position, photo_path").eq("status", "ACTIVE").order("name"),
    db.from("contractors").select("id, name, contractor_type, photo_path").eq("status", "ACTIVE").in("contractor_type", ["ebanista", "pintor"]).order("name"),
    getChecklists(),
  ]);
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);
  const employees = (emps ?? []).map(employee);
  // Quien recibe en embalaje: primero los que tienen ese cargo.
  const packers = [...employees].sort((a, b) => Number(b.position === "Embalaje") - Number(a.position === "Embalaje"));
  const ofType = (type: string) => (cons ?? []).filter((c) => c.contractor_type === type).map(contractor);
  return { assemblers: [...ofType("ebanista"), ...employees], painters: ofType("pintor"), employees: packers, checklists };
}

export interface MovableOrder {
  projectId: string;
  status: string;
  packedFrom: AuthorizationFrom | null;
  items: { id: string; name: string; area: string; needsPaint: boolean; colors: string[] }[];
}

/** Lo que se revisa antes de mover una orden, leído de la base (no de lo que mande el navegador). */
export async function getMovableOrder(orderId: string): Promise<MovableOrder> {
  const db = adminClient();
  const [{ data: o, error }, { data: rows, error: e2 }, { data: last }] = await Promise.all([
    db.from("production_orders").select("status, project_id").eq("id", orderId).maybeSingle(),
    db.from("production_order_items").select("sort_order, project_items(id, name, area, needs_paint, project_item_colors(name, code, location, sort_order))").eq("order_id", orderId).order("sort_order"),
    db.from("production_authorizations").select("from_status").eq("order_id", orderId).eq("kind", "embalaje").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (error || e2) throw new Error((error ?? e2)!.message);
  if (!o) throw new Error("Esa orden ya no existe.");
  type R = { project_items: { id: string; name: string; area: string | null; needs_paint: boolean | null; project_item_colors: { name: string; code: string | null; location: string | null; sort_order: number }[] | null } | null };
  return {
    projectId: o.project_id,
    status: o.status,
    packedFrom: (last?.from_status as AuthorizationFrom | undefined) ?? null,
    items: ((rows ?? []) as unknown as R[]).flatMap(({ project_items: i }) =>
      i
        ? [
            {
              id: i.id,
              name: i.name,
              area: i.area ?? "",
              needsPaint: i.needs_paint ?? true,
              colors: [...(i.project_item_colors ?? [])]
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((c) => (c.location ? `${c.location}: ` : "") + [c.name, c.code].filter(Boolean).join(" · ")),
            },
          ]
        : [],
    ),
  };
}

export async function moveOrder(
  orderId: string,
  from: string,
  to: ProductionStatus,
  actorId: string,
  extra: { assemblers?: Pick<ProductionPerson, "kind" | "id">[]; authorization?: { kind: AuthorizationKind; items: AuthorizedItem[]; input: AuthorizationInput } } = {},
): Promise<void> {
  const a = extra.authorization;
  const { error } = await adminClient().rpc("move_production_order", {
    p_order: orderId,
    p_from: from,
    p_to: to,
    p_actor: actorId,
    ...(extra.assemblers ? { p_assemblers: extra.assemblers.map((p) => (p.kind === "employee" ? { employeeId: p.id } : { contractorId: p.id })) } : {}),
    ...(a
      ? {
          p_authorization: {
            kind: a.kind,
            items: a.items as unknown as Json,
            photos: photosJson(a.input.photos),
            checklist: a.input.checklist,
            finalDate: a.input.finalDate,
            notes: a.input.notes,
            [a.kind === "pintura" ? "receivedContractorId" : "receivedEmployeeId"]: a.input.receivedById,
          } as Json,
        }
      : {}),
  });
  if (error) throw new Error(error.message);
}

/** Las presentaciones de los muebles de un proyecto, por orden (para la pestaña Presentación). */
export async function getProjectPresentations(projectId: string): Promise<{ orderId: string; code: string; date: string; items: AuthorizedItem[] }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("production_authorizations")
    .select("id, order_id, items, created_at, production_orders!inner(code, project_id)")
    .eq("production_orders.project_id", projectId)
    .eq("from_status", "en_armado")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as { order_id: string; items: Json; created_at: string; production_orders: { code: string } }[];
  return rows.map((r) => ({ orderId: r.order_id, code: r.production_orders.code, date: r.created_at, items: itemsOf(r.items).filter((i) => i.photos.length > 0) }));
}
