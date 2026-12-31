import "server-only";

import type { Json } from "@/types/database";
import { adminClient } from "@/lib/notifications/push";
import { createClient } from "@/lib/supabase/server";
import type {
  IssueInput,
  IssueKind,
  IssueStatus,
  Reception,
  ReceptionDoc,
  ReceptionInput,
  ReceptionIssue,
  ReceptionOrder,
  ReceptionPhoto,
  Retales,
} from "@/types/recepcion";
import type { SupplyKind } from "@/types/produccion";
import { itemFeatures } from "@/lib/diseno/features";
import { PRODUCTION_STATUSES, type ProductionStatus } from "@/lib/produccion/flow";
import { mapColors, type ColorRow } from "@/services/diseno";

/**
 * Recepción de la producción (Taller → Recepción). Quien recibe (Héctor) solo tiene Taller: no lee las tablas de la
 * orden (montos, cotizaciones). Esto arma su vista en el servidor con la llave de servicio, con lo justo, y escribe
 * por él. Cada acción revisa antes el permiso (ver `canReceive` en las acciones).
 */

const DOC_KINDS = ["hoja_ruta", "despiece", "optimizacion"] as const;
/** Las instaladas se siguen viendo un tiempo. Las demás, hasta que avancen. */
const INSTALLED_DAYS = 30;

/** Las categorías de Taller del usuario conectado (null = todas). */
/**
 * La foto de Personal (`employee-photos`) de cada usuario: la de su ficha, por el correo con que entra a la app. Solo para
 * mostrar su cara en Producción (Carlos, 31 dic); sin ficha o sin foto, null (sale su inicial).
 */
async function designerPhotos(db: ReturnType<typeof adminClient>, userIds: (string | null)[]): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const { data: profs } = await db.from("profiles").select("id, email").in("id", ids);
  const emails = (profs ?? []).flatMap((p) => (p.email ? [p.email.toLowerCase()] : []));
  if (!emails.length) return out;
  const { data: allowed } = await db.from("allowed_emails").select("email, employee_id").in("email", emails);
  const empIds = [...new Set((allowed ?? []).flatMap((a) => (a.employee_id ? [a.employee_id] : [])))];
  const { data: emps } = empIds.length ? await db.from("payroll_employees").select("id, photo_path").in("id", empIds) : { data: [] };
  const photoOf = new Map((emps ?? []).flatMap((e) => (e.photo_path ? [[e.id, e.photo_path] as const] : [])));
  const empOf = new Map((allowed ?? []).flatMap((a) => (a.employee_id ? [[a.email.toLowerCase(), a.employee_id] as const] : [])));
  for (const p of profs ?? []) {
    const path = p.email ? photoOf.get(empOf.get(p.email.toLowerCase()) ?? "") : undefined;
    if (path) out.set(p.id, path);
  }
  return out;
}

export async function myTallerKinds(): Promise<string[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_taller_kinds");
  if (error) return null;
  return (data as string[] | null) ?? null;
}

export const photosOf = (j: Json): ReceptionPhoto[] =>
  Array.isArray(j)
    ? j.flatMap((p) => {
        const o = p as Record<string, unknown> | null;
        return o && typeof o.id === "string" ? [{ id: o.id, name: typeof o.name === "string" ? o.name : "foto", mimeType: typeof o.mimeType === "string" ? o.mimeType : null }] : [];
      })
    : [];

export const photosJson = (p: ReceptionPhoto[]): Json => p.map((x) => ({ id: x.id, name: x.name, mimeType: x.mimeType })) as unknown as Json;

export async function namesOf(ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unique.length) return new Map();
  const { data } = await adminClient().from("profiles").select("id, full_name, email").in("id", unique);
  return new Map((data ?? []).map((p) => [p.id, p.full_name?.trim() || p.email || ""]));
}

type IssueRow = {
  id: string;
  order_id: string;
  supplier_row_id: string;
  kind: string;
  description: string;
  photos: Json;
  status: string;
  created_by: string | null;
  created_at: string;
  claimed_by: string | null;
  claimed_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
};

function mapIssue(r: IssueRow, names: Map<string, string>): ReceptionIssue {
  return {
    id: r.id,
    supplierRowId: r.supplier_row_id,
    kind: r.kind as IssueKind,
    description: r.description,
    photos: photosOf(r.photos),
    status: r.status as IssueStatus,
    createdAt: r.created_at,
    createdByName: r.created_by ? (names.get(r.created_by) ?? null) : null,
    claimedAt: r.claimed_at,
    claimedByName: r.claimed_by ? (names.get(r.claimed_by) ?? null) : null,
    resolvedAt: r.resolved_at,
    resolvedByName: r.resolved_by ? (names.get(r.resolved_by) ?? null) : null,
    resolutionNote: r.resolution_note,
  };
}

/** Recepción e incidencias de unas órdenes (para Taller y para el bloque «Entregas» de la orden). */
export async function getReceptionState(orderIds: string[]): Promise<{ receptions: Map<string, Reception>; issues: ReceptionIssue[] }> {
  if (!orderIds.length) return { receptions: new Map(), issues: [] };
  const db = adminClient();
  const [{ data: recs, error: e1 }, { data: iss, error: e2 }] = await Promise.all([
    db.from("production_receptions").select("*").in("order_id", orderIds),
    db.from("production_reception_issues").select("*").in("order_id", orderIds).order("created_at"),
  ]);
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);
  const names = await namesOf([
    ...(recs ?? []).map((r) => r.received_by),
    ...(iss ?? []).flatMap((i) => [i.created_by, i.claimed_by, i.resolved_by]),
  ]);
  const receptions = new Map<string, Reception>(
    (recs ?? []).map((r) => [
      r.supplier_row_id,
      { complete: r.complete, retales: r.retales as Retales, note: r.note, photos: photosOf(r.photos), receivedAt: r.received_at, receivedByName: r.received_by ? (names.get(r.received_by) ?? null) : null },
    ]),
  );
  return { receptions, issues: (iss ?? []).map((i) => mapIssue(i, names)) };
}

/** Las órdenes desde que se piden hasta que se instalan (y las instaladas en los últimos días). */
export async function getReceptionOrders(): Promise<ReceptionOrder[]> {
  const db = adminClient();
  const since = new Date(Date.now() - INSTALLED_DAYS * 86400000).toISOString();
  const { data: orders, error } = await db
    .from("production_orders")
    .select("id, code, status, status_since, created_by, project_id, projects(name)")
    .or(`status.in.(${PRODUCTION_STATUSES.filter((s) => s !== "instalada").join(",")}),and(status.eq.instalada,status_since.gte.${since})`)
    .order("status_since", { ascending: true });
  if (error) throw new Error(error.message);
  const list = (orders ?? []) as unknown as { id: string; code: string; project_id: string; status: ProductionStatus; status_since: string; created_by: string | null; projects: { name: string } | null }[];
  if (!list.length) return [];
  const ids = list.map((o) => o.id);
  const [{ data: sups, error: e1 }, { data: files, error: e2 }, state, names, photos, { data: offcuts }, { data: colorRows }] = await Promise.all([
    db.from("production_order_suppliers").select("id, order_id, supplier_id, supplies, supplies_note, delivery_date, created_at, suppliers(name)").in("order_id", ids).order("created_at"),
    db.from("production_order_files").select("drive_file_id, order_id, kind, name, mime_type, created_at").in("order_id", ids).in("kind", [...DOC_KINDS]).order("created_at"),
    getReceptionState(ids),
    namesOf(list.map((o) => o.created_by)),
    designerPhotos(db, list.map((o) => o.created_by)),
    db.from("inventory_offcuts").select("supplier_row_id, material, thickness_mm, length_mm, width_mm, qty").in("order_id", ids).order("created_at"),
    db
      .from("production_order_items")
      .select("order_id, color, sort_order, project_items(id, name, area, notes, needs_paint, quote_section_id, project_item_colors(id, sort_order, location, name, code, family, sample_id, created_at, hex))")
      .in("order_id", ids),
  ]);
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);
  type C = {
    order_id: string;
    color: string | null;
    sort_order: number | null;
    project_items: { id: string; name: string; area: string | null; notes: string | null; needs_paint: boolean | null; quote_section_id: string | null; project_item_colors: ColorRow[] | null } | null;
  };
  const itemRows = ((colorRows ?? []) as unknown as C[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  // Lo que lleva cada ítem (luz, vidrio, metal…), igual que en Diseño: de la receta de su cotización y su descripción.
  const sectionIds = [...new Set(itemRows.flatMap((r) => (r.project_items?.quote_section_id ? [r.project_items.quote_section_id] : [])))];
  const { data: lines } = sectionIds.length ? await db.from("quote_lines").select("section_id, category").in("section_id", sectionIds) : { data: [] };
  const categories = new Map<string, string[]>();
  for (const l of lines ?? []) if (l.category) categories.set(l.section_id, [...(categories.get(l.section_id) ?? []), l.category]);
  type S = { id: string; order_id: string; supplies: string; supplies_note: string | null; delivery_date: string | null; suppliers: { name: string } | null };
  const supRows = (sups ?? []) as unknown as S[];
  return list.map((o) => ({
    id: o.id,
    code: o.code,
    projectId: o.project_id,
    projectName: o.projects?.name ?? "Proyecto",
    designerName: o.created_by ? (names.get(o.created_by) ?? null) : null,
    designerPhotoPath: o.created_by ? (photos.get(o.created_by) ?? null) : null,
    status: o.status,
    statusSince: o.status_since,
    docs: (files ?? [])
      .filter((f) => f.order_id === o.id)
      .map((f): ReceptionDoc => ({ id: f.drive_file_id, kind: f.kind as ReceptionDoc["kind"], name: f.name, mimeType: f.mime_type })),
    deliveries: supRows
      .filter((s) => s.order_id === o.id)
      .map((s) => ({
        supplierRowId: s.id,
        supplierName: s.suppliers?.name ?? "Proveedor",
        supplies: s.supplies as SupplyKind,
        suppliesNote: s.supplies_note,
        deliveryDate: s.delivery_date,
        reception: state.receptions.get(s.id) ?? null,
        issues: state.issues.filter((i) => i.supplierRowId === s.id),
        offcuts: (offcuts ?? [])
          .filter((x) => x.supplier_row_id === s.id)
          .map((x) => ({ material: x.material, thicknessMm: x.thickness_mm == null ? null : Number(x.thickness_mm), lengthMm: Number(x.length_mm), widthMm: Number(x.width_mm), qty: x.qty })),
      })),
    items: itemRows.flatMap((r) => {
      const i = r.order_id === o.id ? r.project_items : null;
      if (!i) return [];
      const cats = i.quote_section_id ? categories.get(i.quote_section_id) : undefined;
      return [{ id: i.id, name: i.name, area: i.area ?? "", needsPaint: i.needs_paint ?? true, colors: mapColors(i.project_item_colors), features: itemFeatures(i.notes, cats) }];
    }),
    materials: [
      ...new Set(
        itemRows
          .filter((r) => r.order_id === o.id)
          .flatMap((r) => [...(r.project_items?.project_item_colors ?? []).map((c) => c.name), ...(r.color ? [r.color] : [])])
          .map((n) => n.trim())
          .filter(Boolean),
      ),
    ].sort(),
  }));
}

/** El proveedor de la orden y su orden (para revisar que se pueda recibir). */
export async function getSupplierRow(supplierRowId: string): Promise<{ orderId: string; status: string; projectId: string }> {
  const { data, error } = await adminClient()
    .from("production_order_suppliers")
    .select("order_id, production_orders!inner(status, project_id)")
    .eq("id", supplierRowId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ese proveedor ya no está en la orden.");
  const o = (data as unknown as { order_id: string; production_orders: { status: string; project_id: string } });
  return { orderId: o.order_id, status: o.production_orders.status, projectId: o.production_orders.project_id };
}

export async function getIssue(issueId: string): Promise<{ orderId: string; projectId: string; status: IssueStatus }> {
  const { data, error } = await adminClient()
    .from("production_reception_issues")
    .select("order_id, status, production_orders!inner(project_id)")
    .eq("id", issueId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ese problema ya no existe.");
  const r = data as unknown as { order_id: string; status: IssueStatus; production_orders: { project_id: string } };
  return { orderId: r.order_id, projectId: r.production_orders.project_id, status: r.status };
}

export async function getOrderCode(orderId: string): Promise<string | null> {
  const { data } = await adminClient().from("production_orders").select("code").eq("id", orderId).maybeSingle();
  return data?.code ?? null;
}

/** La carpeta de la orden en Drive (donde están sus documentos): de ahí cuelga RECEPCION. */
export async function getOrderDocFolderSource(orderId: string): Promise<string | null> {
  const { data } = await adminClient().from("production_order_files").select("drive_file_id").eq("order_id", orderId).in("kind", [...DOC_KINDS]).limit(1).maybeSingle();
  return data?.drive_file_id ?? null;
}

export async function saveReception(supplierRowId: string, orderId: string, input: ReceptionInput, userId: string): Promise<void> {
  const db = adminClient();
  // Primero los problemas (así la orden no pasa a «Recibida» un momento y avisa de más).
  if (input.issues.length) await addIssues(supplierRowId, orderId, input.issues, userId);
  const { error } = await db.from("production_receptions").upsert(
    {
      order_id: orderId,
      supplier_row_id: supplierRowId,
      complete: input.complete,
      retales: input.retales,
      note: input.note?.trim() || null,
      photos: photosJson(input.photos),
      received_by: userId,
      received_at: new Date().toISOString(),
    },
    { onConflict: "supplier_row_id" },
  );
  if (error) throw new Error(error.message);
  if (input.offcuts.length) {
    const name = (await namesOf([userId])).get(userId) ?? null;
    const { error: e2 } = await db.from("inventory_offcuts").insert(
      input.offcuts.map((o) => ({
        material: o.material.trim(),
        thickness_mm: o.thicknessMm,
        length_mm: o.lengthMm,
        width_mm: o.widthMm,
        qty: o.qty,
        order_id: orderId,
        supplier_row_id: supplierRowId,
        created_by: userId,
        created_by_name: name,
      })),
    );
    if (e2) throw new Error(e2.message);
  }
}

export async function addIssues(supplierRowId: string, orderId: string, issues: IssueInput[], userId: string): Promise<void> {
  const { error } = await adminClient()
    .from("production_reception_issues")
    .insert(issues.map((i) => ({ order_id: orderId, supplier_row_id: supplierRowId, kind: i.kind, description: i.description.trim(), photos: photosJson(i.photos), created_by: userId })));
  if (error) throw new Error(error.message);
}

export async function setIssueStatus(issueId: string, status: IssueStatus, userId: string, note?: string | null): Promise<void> {
  const now = new Date().toISOString();
  const patch =
    status === "reclamada"
      ? { status, claimed_by: userId, claimed_at: now }
      : status === "resuelta"
        ? { status, resolved_by: userId, resolved_at: now, resolution_note: note?.trim() || null }
        : { status, resolved_by: null, resolved_at: null, resolution_note: null };
  const { error } = await adminClient().from("production_reception_issues").update(patch).eq("id", issueId);
  if (error) throw new Error(error.message);
}

/** ¿Es un archivo que Taller puede abrir? Documentos de la orden (sin cotizaciones), fotos de la recepción o de una autorización. */
export async function isReceptionFile(driveFileId: string): Promise<boolean> {
  const db = adminClient();
  const needle = JSON.stringify([{ id: driveFileId }]);
  const [{ data: doc }, { data: rec }, { data: iss }, { data: aut }, { data: pre }] = await Promise.all([
    db.from("production_order_files").select("id, production_orders!inner(status)").eq("drive_file_id", driveFileId).in("kind", [...DOC_KINDS]).in("production_orders.status", [...PRODUCTION_STATUSES]).limit(1),
    db.from("production_receptions").select("id").filter("photos", "cs", needle).limit(1),
    db.from("production_reception_issues").select("id").filter("photos", "cs", needle).limit(1),
    db.from("production_authorizations").select("id").filter("photos", "cs", needle).limit(1),
    db.from("production_authorizations").select("id").filter("items", "cs", JSON.stringify([{ photos: [{ id: driveFileId }] }])).limit(1),
  ]);
  return !!(doc?.length || rec?.length || iss?.length || aut?.length || pre?.length);
}
