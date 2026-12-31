import "server-only";

import { createClient } from "@/lib/supabase/server";
import { formatPhonePA } from "@/lib/almacen/inventory";
import type { Database, Json } from "@/types/database";
import type {
  AdjustmentReason, AdjustmentRequest,
  InternalUse,
  LineDestination,
  InventoryCategory,
  InventoryIssue,
  InventoryItem,
  InventoryMovement,
  InventoryPerson,
  InventoryUnit,
  ItemKind,
  OrderDelivery,
  OrderStatus,
  PendingReturn,
  ProjectSupplyLine,
  PurchaseOrder,
  PurchaseRequest,
  RequestStatus,
  Supplier,
  SupplierContact,
  SupplierKind,
  SupplierRubro,
  Tool,
  ToolCategory,
  ToolCondition,
  ToolLoan,
  ToolStatus,
} from "@/types/almacen";

/**
 * Capa de datos del Almacén. La existencia nunca se escribe desde acá: las
 * salidas, recepciones y ajustes van por las funciones de la base
 * (`register_inventory_issue`, `receive_purchase_order`,
 * `register_inventory_adjustment`), que escriben el movimiento y mueven la
 * existencia en la misma transacción. Los costos viven aparte y la RLS los
 * esconde a quien no tiene Compras ni Costos del almacén: acá se piden igual
 * y llegan vacíos.
 */

type Tables = Database["public"]["Tables"];
type SupplierRow = Tables["suppliers"]["Row"];
type ItemRow = Tables["inventory_items"]["Row"];
type VariantRow = Tables["inventory_variants"]["Row"];
type RequestRow = Tables["purchase_requests"]["Row"];

const num = (v: number | string | null): number | null => (v == null ? null : Number(v));

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

// ── Proveedores ─────────────────────────────────────────────────────────

function parseContacts(raw: unknown): SupplierContact[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({ name: String(c.name ?? ""), role: String(c.role ?? ""), whatsapp: String(c.whatsapp ?? "") }));
}

function mapSupplier(r: SupplierRow): Supplier {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind as SupplierKind,
    rubros: (r.rubros ?? []) as SupplierRubro[],
    specialty: r.specialty,
    contacts: parseContacts(r.contacts),
    contactName: r.contact_name,
    phone: r.phone,
    whatsapp: r.whatsapp,
    email: r.email,
    address: r.address,
    notes: r.notes,
    active: r.active,
  };
}

export async function getSuppliers(): Promise<Supplier[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("suppliers").select("*").order("name");
  fail(error);
  return (data ?? []).map(mapSupplier);
}

export type SupplierInput = Omit<Supplier, "id">;

function supplierRow(input: SupplierInput) {
  const clean = (s: string | null) => (s?.trim() ? s.trim() : null);
  // Contactos sin nada se descartan; el primero manda en contact_name / whatsapp.
  const contacts = input.contacts
    .map((c) => ({ name: c.name.trim(), role: c.role.trim(), whatsapp: formatPhonePA(c.whatsapp) ?? "" }))
    .filter((c) => c.name || c.whatsapp);
  const main = contacts[0];
  return {
    name: input.name.trim(),
    kind: input.kind,
    rubros: input.rubros,
    specialty: clean(input.specialty),
    contacts,
    contact_name: main ? clean(main.name) : null,
    phone: formatPhonePA(input.phone),
    whatsapp: main ? clean(main.whatsapp) : null,
    email: clean(input.email),
    address: clean(input.address),
    notes: clean(input.notes),
    active: input.active,
  };
}

export async function createSupplier(input: SupplierInput): Promise<Supplier> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("suppliers").insert(supplierRow(input)).select("*").single();
  fail(error);
  return mapSupplier(data!);
}

export async function updateSupplier(id: string, input: SupplierInput): Promise<Supplier> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("suppliers").update(supplierRow(input)).eq("id", id).select("*").single();
  fail(error);
  return mapSupplier(data!);
}

// ── Catálogo ────────────────────────────────────────────────────────────

export async function getCategories(): Promise<InventoryCategory[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_categories").select("*").order("sort_order");
  fail(error);
  return (data ?? []).map((c) => ({ id: c.id, name: c.name, sortOrder: c.sort_order }));
}

/** Productos con sus variantes, proveedores y (si se pueden ver) costos. */
export async function getCatalog(): Promise<InventoryItem[]> {
  const supabase = await createClient();
  const [items, variants, links, costs] = await Promise.all([
    supabase.from("inventory_items").select("*").order("name"),
    supabase.from("inventory_variants").select("*").order("sort_order").order("label"),
    supabase.from("inventory_item_suppliers").select("*"),
    supabase.from("inventory_costs").select("variant_id, unit_cost_cents"),
  ]);
  fail(items.error);
  fail(variants.error);
  // Sin Almacén no se ven los proveedores; sin Compras/Costos, los costos: llegan vacíos.
  const cost = new Map((costs.data ?? []).map((c) => [c.variant_id, Number(c.unit_cost_cents)]));
  const byItem = new Map<string, VariantRow[]>();
  for (const v of variants.data ?? []) byItem.set(v.item_id, [...(byItem.get(v.item_id) ?? []), v]);
  const linksByItem = new Map<string, NonNullable<typeof links.data>>();
  for (const l of links.data ?? []) linksByItem.set(l.item_id, [...(linksByItem.get(l.item_id) ?? []), l]);

  return (items.data ?? []).map((i: ItemRow) => ({
    id: i.id,
    name: i.name,
    categoryId: i.category_id,
    unit: i.unit as InventoryUnit,
    allowsDecimals: i.allows_decimals,
    kind: i.kind as ItemKind,
    notes: i.notes,
    photoPath: i.photo_path,
    active: i.active,
    variants: (byItem.get(i.id) ?? []).map((v) => ({
      id: v.id,
      itemId: v.item_id,
      label: v.label,
      stockQty: Number(v.stock_qty),
      minQty: num(v.min_qty),
      reorderQty: num(v.reorder_qty),
      sortOrder: v.sort_order,
      active: v.active,
      unitCostCents: cost.get(v.id) ?? null,
      packLabel: v.pack_label,
      packQty: num(v.pack_qty),
    })),
    suppliers: (linksByItem.get(i.id) ?? []).map((l) => ({
      supplierId: l.supplier_id,
      isPrimary: l.is_primary,
      supplierRef: l.supplier_ref,
    })),
  }));
}

export interface ItemInput {
  name: string;
  categoryId: string | null;
  unit: InventoryUnit;
  allowsDecimals: boolean;
  kind: ItemKind;
  notes: string | null;
  active: boolean;
  /** Variantes: con id se actualizan; sin id se crean; las que falten se desactivan. */
  variants: {
    id?: string;
    label: string;
    minQty: number | null;
    reorderQty: number | null;
    active: boolean;
    unitCostCents: number | null;
    packLabel: string | null;
    packQty: number | null;
  }[];
  suppliers: { supplierId: string; isPrimary: boolean }[];
}

function itemRow(input: ItemInput) {
  return {
    name: input.name.trim(),
    category_id: input.categoryId,
    unit: input.unit,
    allows_decimals: input.allowsDecimals,
    kind: input.kind,
    notes: input.notes?.trim() || null,
    active: input.active,
  };
}

/** Devuelve cuántas variantes quitadas quedaron desactivadas (tenían historial). */
async function saveItemChildren(itemId: string, input: ItemInput): Promise<number> {
  const supabase = await createClient();
  const { data: existing, error } = await supabase.from("inventory_variants").select("id").eq("item_id", itemId);
  fail(error);
  const keep = new Set(input.variants.map((v) => v.id).filter(Boolean));
  const variants = input.variants.length
    ? input.variants
    : [{ label: "", minQty: null, reorderQty: null, active: true, unitCostCents: null, packLabel: null, packQty: null }];
  for (const [i, v] of variants.entries()) {
    const packQty = v.packQty != null && v.packQty > 1 ? v.packQty : null;
    const row = {
      label: v.label.trim(),
      min_qty: v.minQty,
      reorder_qty: v.reorderQty,
      active: v.active,
      sort_order: i,
      pack_label: packQty ? v.packLabel?.trim() || null : null,
      pack_qty: packQty,
    };
    const res = v.id
      ? await supabase.from("inventory_variants").update(row).eq("id", v.id).select("id").single()
      : await supabase.from("inventory_variants").insert({ ...row, item_id: itemId }).select("id").single();
    fail(res.error);
    const variantId = res.data!.id;
    if (v.unitCostCents == null) {
      fail((await supabase.from("inventory_costs").delete().eq("variant_id", variantId)).error);
    } else {
      fail(
        (await supabase.from("inventory_costs").upsert({ variant_id: variantId, unit_cost_cents: v.unitCostCents, purchase_line_id: null })).error,
      );
    }
  }
  // Las que se quitaron se borran; si ya tienen historial (movimientos,
  // pedidos o solicitudes, la base lo impide) quedan desactivadas.
  let deactivated = 0;
  for (const id of (existing ?? []).map((v) => v.id).filter((id) => !keep.has(id))) {
    const del = await supabase.from("inventory_variants").delete().eq("id", id);
    if (!del.error) continue;
    if (del.error.code !== "23503") fail(del.error);
    fail((await supabase.from("inventory_variants").update({ active: false }).eq("id", id)).error);
    deactivated += 1;
  }

  fail((await supabase.from("inventory_item_suppliers").delete().eq("item_id", itemId)).error);
  if (input.suppliers.length) {
    const rows = input.suppliers.map((s) => ({
      item_id: itemId,
      supplier_id: s.supplierId,
      is_primary: s.isPrimary,
    }));
    fail((await supabase.from("inventory_item_suppliers").insert(rows)).error);
  }
  return deactivated;
}

/**
 * Deja al proveedor como principal de los productos que todavía no tienen
 * ninguno (al pedirles por primera vez). A los que ya tienen, no les toca nada.
 */
/** Assign from review without replacing pack sizes, references, or other suppliers.
 * Demote the old primary before promoting the selected supplier in one statement.
 */
export async function assignItemSupplier(itemId: string, supplierId: string, primary: boolean): Promise<void> {
  const supabase = await createClient();
  const supplier = await supabase.from("suppliers").select("id").eq("id", supplierId).eq("active", true).single();
  fail(supplier.error);
  if (!supplier.data) throw new Error("Elige un proveedor activo del directorio.");
  if (!primary) {
    fail((await supabase.from("inventory_item_suppliers").upsert(
      { item_id: itemId, supplier_id: supplierId, is_primary: false },
      { onConflict: "item_id,supplier_id", ignoreDuplicates: true },
    )).error);
    return;
  }
  const existing = await supabase.from("inventory_item_suppliers").select("*").eq("item_id", itemId);
  fail(existing.error);
  const links = existing.data ?? [];
  const selected = links.find((link) => link.supplier_id === supplierId);
  const rows = [
    ...links.filter((link) => link.supplier_id !== supplierId).map((link) => ({ ...link, is_primary: false })),
    { item_id: itemId, supplier_id: supplierId, pack_label: null, pack_qty: null, supplier_ref: null, notes: null, ...selected, is_primary: true },
  ];
  fail((await supabase.from("inventory_item_suppliers").upsert(rows, { onConflict: "item_id,supplier_id" })).error);
}

export async function linkSupplierToItems(supplierId: string, itemIds: string[]): Promise<number> {
  const ids = [...new Set(itemIds)];
  if (ids.length === 0) return 0;
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_item_suppliers").select("item_id").in("item_id", ids);
  fail(error);
  const linked = new Set((data ?? []).map((r) => r.item_id));
  const rows = ids.filter((id) => !linked.has(id)).map((item_id) => ({ item_id, supplier_id: supplierId, is_primary: true }));
  if (rows.length) fail((await supabase.from("inventory_item_suppliers").insert(rows)).error);
  return rows.length;
}

export async function createItem(input: ItemInput): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_items").insert(itemRow(input)).select("id").single();
  fail(error);
  await saveItemChildren(data!.id, input);
  return data!.id;
}

/** Devuelve cuántas variantes quitadas quedaron desactivadas en vez de borradas. */
export async function updateItem(id: string, input: ItemInput): Promise<number> {
  const supabase = await createClient();
  fail((await supabase.from("inventory_items").update(itemRow(input)).eq("id", id)).error);
  return saveItemChildren(id, input);
}

/**
 * Borra un producto con sus variantes, solo si nunca tuvo movimientos ni
 * solicitudes (si los tuvo, se desactiva: así no se pierde el historial).
 * También borra su foto.
 */
export async function deleteItem(id: string): Promise<void> {
  const supabase = await createClient();
  const { data: variants, error } = await supabase.from("inventory_variants").select("id").eq("item_id", id);
  fail(error);
  const ids = (variants ?? []).map((v) => v.id);
  if (ids.length) {
    const [movs, reqs] = await Promise.all([
      supabase.from("inventory_movements").select("id", { count: "exact", head: true }).in("variant_id", ids),
      supabase.from("purchase_requests").select("id", { count: "exact", head: true }).in("variant_id", ids),
    ]);
    if ((movs.count ?? 0) > 0 || (reqs.count ?? 0) > 0) {
      throw new Error("Este producto ya tiene movimientos o solicitudes: desactívalo en vez de borrarlo.");
    }
  }
  const { data: item } = await supabase.from("inventory_items").select("photo_path").eq("id", id).maybeSingle();
  fail((await supabase.from("inventory_items").delete().eq("id", id)).error);
  if (item?.photo_path) await supabase.storage.from("inventory-photos").remove([item.photo_path]);
}

export interface VariantLevels {
  variantId: string;
  minQty: number | null;
  reorderQty: number | null;
}

/** Mínimo y "pedir hasta" de las variantes de un producto, y su nota (pantalla de revisión). */
export async function saveItemLevels(itemId: string, levels: VariantLevels[], notes: string | null): Promise<void> {
  const supabase = await createClient();
  for (const l of levels) {
    if (l.minQty != null && l.minQty < 0) throw new Error("El mínimo no puede ser negativo.");
    if (l.reorderQty != null && l.minQty != null && l.reorderQty < l.minQty) throw new Error("\"Pedir hasta\" no puede ser menor que el mínimo.");
    fail(
      (await supabase.from("inventory_variants").update({ min_qty: l.minQty, reorder_qty: l.reorderQty }).eq("id", l.variantId).eq("item_id", itemId))
        .error,
    );
  }
  fail((await supabase.from("inventory_items").update({ notes }).eq("id", itemId)).error);
}

/** Guarda (o quita) la foto del producto. El archivo ya lo subió el navegador al bucket. */
export async function setItemPhoto(id: string, path: string | null): Promise<void> {
  const supabase = await createClient();
  fail((await supabase.from("inventory_items").update({ photo_path: path }).eq("id", id)).error);
}

// ── Personal y proyectos (para las salidas) ─────────────────────────────

export async function getInventoryPeople(): Promise<InventoryPerson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("inventory_people");
  fail(error);
  return (data ?? [])
    .map((p) => ({
      kind: p.kind as InventoryPerson["kind"],
      id: p.id,
      name: p.name,
      active: p.active,
      contractorType: p.contractor_type,
      photoPath: p.photo_path,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Lo que salió del almacén para un proyecto (la base decide quién lo ve y quién ve el costo). */
export async function getProjectSupplies(projectId: string): Promise<ProjectSupplyLine[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_supplies", { p_project: projectId });
  fail(error);
  return (data ?? []).map((r) => ({
    id: r.movement_id,
    issuedOn: r.issued_on,
    issueId: r.issue_id,
    variantId: r.variant_id,
    name: r.variant_label ? `${r.item_name} · ${r.variant_label}` : r.item_name,
    photoPath: r.photo_path,
    unit: r.unit,
    qty: Number(r.qty),
    recipient: r.recipient,
    unitCostCents: r.unit_cost_cents != null ? Number(r.unit_cost_cents) : null,
  }));
}

export async function getWarehouseProjects(): Promise<{ id: string; name: string; active: boolean }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("id, name, status").order("name");
  fail(error);
  return (data ?? []).map((p) => ({ id: p.id, name: p.name, active: p.status === "ACTIVE" }));
}

// ── Salidas ─────────────────────────────────────────────────────────────

export async function getIssues(limit = 200): Promise<InventoryIssue[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_issues")
    .select("*, inventory_movements(variant_id, qty, stock_after)")
    .order("issued_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  fail(error);
  return (data ?? []).map((r) => ({
    id: r.id,
    issuedOn: r.issued_on,
    employeeId: r.recipient_employee_id,
    contractorId: r.recipient_contractor_id,
    projectId: r.project_id,
    internalUse: r.internal_use as InternalUse | null,
    notes: r.notes,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
    lines: (r.inventory_movements ?? []).map((m) => ({ variantId: m.variant_id, qty: -Number(m.qty), stockAfter: Number(m.stock_after) })),
  }));
}

export interface IssueInput {
  issuedOn: string | null;
  recipient: { kind: "empleado" | "contratista"; id: string };
  projectId: string | null;
  internalUse: InternalUse | null;
  notes: string | null;
  lines: { variantId: string; qty: number }[];
}

export async function registerIssue(input: IssueInput): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_inventory_issue", {
    p_issued_on: input.issuedOn,
    p_employee_id: input.recipient.kind === "empleado" ? input.recipient.id : null,
    p_contractor_id: input.recipient.kind === "contratista" ? input.recipient.id : null,
    p_project_id: input.projectId,
    p_internal_use: input.internalUse,
    p_notes: input.notes,
    p_lines: input.lines.map((l) => ({ variant_id: l.variantId, qty: l.qty })) as Json,
  });
  fail(error);
  return data as string;
}

// ── Solicitudes de compra ───────────────────────────────────────────────

function mapRequest(r: RequestRow, cost?: number): PurchaseRequest {
  return {
    id: r.id,
    variantId: r.variant_id,
    supplierId: r.supplier_id,
    unitCostCents: cost ?? null,
    description: r.description,
    qty: Number(r.qty),
    unit: r.unit,
    projectId: r.project_id,
    reason: r.reason,
    status: r.status as RequestStatus,
    auto: r.auto,
    forProject: r.for_project,
    photoPath: r.photo_path,
    attachmentPath: r.attachment_path,
    attachmentName: r.attachment_name,
    orderLineId: r.order_line_id,
    createdBy: r.created_by,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
  };
}

/** Compras ve todas; el resto, las suyas (RLS). */
export async function getPurchaseRequests(): Promise<PurchaseRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("purchase_requests").select("*").order("created_at", { ascending: false }).limit(500);
  fail(error);
  // Precios puestos en Por pedir: la RLS solo los entrega a Compras y Costos (a los demás, nada).
  const pendingIds = (data ?? []).filter((r) => r.status === "pendiente").map((r) => r.id);
  const costs = pendingIds.length
    ? ((await supabase.from("purchase_request_costs").select("request_id, unit_cost_cents").in("request_id", pendingIds)).data ?? [])
    : [];
  const cost = new Map(costs.map((c) => [c.request_id, Number(c.unit_cost_cents)]));
  return (data ?? []).map((r) => mapRequest(r, cost.get(r.id)));
}

export interface RequestInput {
  variantId: string | null;
  description: string;
  qty: number;
  unit: string | null;
  projectId: string | null;
  reason: string | null;
  supplierId?: string | null;
  /** Especial para proyecto (texto libre, con proyecto): al llegar, va a Apartados. */
  forProject?: boolean;
  /** Solo para recordar el proveedor en el producto (no se guarda en la solicitud). */
  itemId?: string | null;
}

export async function createPurchaseRequest(input: RequestInput, userId: string): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("purchase_requests").insert({
    variant_id: input.variantId,
    description: input.description.trim(),
    qty: input.qty,
    unit: input.unit,
    project_id: input.projectId,
    reason: input.reason?.trim() || null,
    supplier_id: input.supplierId ?? null,
    for_project: !!input.forProject && !input.variantId && !!input.projectId,
    created_by: userId,
  }).select("id").single();
  fail(error);
  return data!.id;
}

/** Cambiar el proveedor de solicitudes pendientes (pasan al grupo de ese proveedor en Por pedir). */
export async function setRequestsSupplier(ids: string[], supplierId: string): Promise<void> {
  if (ids.length === 0) return;
  const supabase = await createClient();
  fail((await supabase.from("purchase_requests").update({ supplier_id: supplierId }).in("id", ids).eq("status", "pendiente")).error);
}

/** Precio por unidad base de una solicitud (Compras); null lo quita. */
export async function setRequestCost(id: string, unitCostCents: number | null): Promise<void> {
  const supabase = await createClient();
  if (unitCostCents == null) fail((await supabase.from("purchase_request_costs").delete().eq("request_id", id)).error);
  else fail((await supabase.from("purchase_request_costs").upsert({ request_id: id, unit_cost_cents: unitCostCents, updated_at: new Date().toISOString() })).error);
}

export async function updatePurchaseRequest(id: string, patch: { qty?: number; status?: RequestStatus }): Promise<void> {
  const supabase = await createClient();
  fail((await supabase.from("purchase_requests").update(patch).eq("id", id)).error);
}

export interface RequestEdit {
  /** Solo las de texto libre. */
  description?: string;
  qty: number;
  unit?: string;
  projectId: string | null;
  reason: string | null;
  /** Especial para proyecto (solo texto libre, con proyecto). undefined = no tocar. */
  forProject?: boolean;
  /** Proveedor (solo quien ve el Almacén). undefined = no tocar. */
  supplierId?: string | null;
}

/** Poner, cambiar o quitar el archivo (cotización o factura) de una solicitud. Devuelve el anterior. */
export async function setRequestAttachment(id: string, path: string | null, name: string | null): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_request_attachment", { p_id: id, p_path: path, p_name: name });
  fail(error);
  return data ?? null;
}

/** El link o las notas de una solicitud, también ya pedida (quien la pidió o Compras). */
export async function setRequestNotes(id: string, notes: string | null): Promise<void> {
  const supabase = await createClient();
  fail((await supabase.rpc("set_request_notes", { p_id: id, p_notes: notes?.trim() || "" })).error);
}

/** Para qué es cada línea de los pedidos recientes (proyecto, especial, foto). Solo con Almacén. */
export async function getLineDestinations(): Promise<LineDestination[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("purchase_line_destinations");
  // Si la función no está (base sin actualizar) o no hay permiso, la pantalla sigue sin el dato.
  if (error) return [];
  return (data ?? []).map((d) => ({
    lineId: d.line_id,
    forProject: d.for_project,
    projectId: d.project_id,
    projectName: d.project_name,
    photoPath: d.photo_path,
    attachmentPath: d.attachment_path ?? null,
    attachmentName: d.attachment_name ?? null,
    notes: d.notes,
    requestedBy: d.requested_by,
  }));
}

/** Poner, cambiar o quitar la foto de una solicitud (pendiente o ya pedida). Devuelve la foto anterior. */
export async function setRequestPhoto(id: string, path: string | null): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_request_photo", { p_id: id, p_path: path });
  fail(error);
  return data ?? null;
}

/** Editar una solicitud pendiente (la RLS deja a quien la pidió o a Compras). */
export async function editPurchaseRequest(id: string, input: RequestEdit): Promise<void> {
  if (!(input.qty > 0)) throw new Error("Pon la cantidad");
  if (input.description !== undefined && !input.description.trim()) throw new Error("Escribe qué es");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_requests")
    .update({
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.unit !== undefined ? { unit: input.unit } : {}),
      ...(input.forProject !== undefined ? { for_project: input.forProject && !!input.projectId } : {}),
      ...(input.supplierId !== undefined ? { supplier_id: input.supplierId } : {}),
      qty: input.qty,
      project_id: input.projectId,
      reason: input.reason?.trim() || null,
    })
    .eq("id", id)
    .eq("status", "pendiente")
    .select("id");
  fail(error);
  if (!data?.length) throw new Error("Ya no se puede editar: ya se pidió o no es tuya");
}

// ── Pedidos ─────────────────────────────────────────────────────────────

export async function getPurchaseOrders(limit = 100): Promise<PurchaseOrder[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_orders")
    .select("*, purchase_order_lines(*)")
    .order("ordered_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  fail(error);
  const lineIds = (data ?? []).flatMap((o) => (o.purchase_order_lines ?? []).map((l) => l.id));
  const costs = lineIds.length
    ? ((await supabase.from("purchase_order_line_costs").select("line_id, total_cents").in("line_id", lineIds)).data ?? [])
    : [];
  const cost = new Map(costs.map((c) => [c.line_id, Number(c.total_cents)]));
  return (data ?? []).map((o) => ({
    id: o.id,
    supplierId: o.supplier_id,
    status: o.status as OrderStatus,
    delivery: o.delivery === "entrega" || o.delivery === "retiro" ? o.delivery : null,
    orderedOn: o.ordered_on,
    invoiceRef: o.invoice_ref,
    notes: o.notes,
    createdByName: o.created_by_name,
    createdAt: o.created_at,
    lines: (o.purchase_order_lines ?? [])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((l) => ({
        id: l.id,
        variantId: l.variant_id,
        description: l.description,
        qty: Number(l.qty),
        receivedQty: Number(l.received_qty),
        unit: l.unit,
        totalCents: cost.get(l.id) ?? null,
      })),
  }));
}

export async function createPurchaseOrder(
  supplierId: string,
  requestIds: string[],
  notes: string | null,
  delivery: OrderDelivery,
): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_purchase_order", { p_supplier_id: supplierId, p_request_ids: requestIds, p_notes: notes });
  fail(error);
  const id = data as string;
  fail((await supabase.from("purchase_orders").update({ delivery }).eq("id", id)).error);
  return id;
}

/** Cambiar si lo traen o hay que retirarlo. */
export async function setOrderDelivery(orderId: string, delivery: OrderDelivery): Promise<void> {
  const supabase = await createClient();
  fail((await supabase.from("purchase_orders").update({ delivery }).eq("id", orderId)).error);
}

export async function receivePurchaseOrder(orderId: string, receivedOn: string | null, lines: { lineId: string; qty: number }[]) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_purchase_order", {
    p_order_id: orderId,
    p_received_on: receivedOn,
    p_lines: lines.map((l) => ({ line_id: l.lineId, qty: l.qty })) as Json,
  });
  fail(error);
}

/** Factura: número y costo total por línea. */
export async function saveOrderInvoice(orderId: string, invoiceRef: string | null, costs: { lineId: string; totalCents: number | null }[]) {
  const supabase = await createClient();
  fail((await supabase.from("purchase_orders").update({ invoice_ref: invoiceRef?.trim() || null }).eq("id", orderId)).error);
  const set = costs.filter((c) => c.totalCents != null).map((c) => ({ line_id: c.lineId, total_cents: c.totalCents! }));
  if (set.length) fail((await supabase.from("purchase_order_line_costs").upsert(set)).error);
  const cleared = costs.filter((c) => c.totalCents == null).map((c) => c.lineId);
  if (cleared.length) fail((await supabase.from("purchase_order_line_costs").delete().in("line_id", cleared)).error);
}

/** Cancelar un pedido sin nada recibido: sus solicitudes vuelven a pendientes. */
export async function cancelPurchaseOrder(orderId: string): Promise<void> {
  const supabase = await createClient();
  const { data: lines, error } = await supabase.from("purchase_order_lines").select("id, received_qty").eq("order_id", orderId);
  fail(error);
  if ((lines ?? []).some((l) => Number(l.received_qty) > 0)) throw new Error("Ya se recibió algo de este pedido: no se puede cancelar.");
  const ids = (lines ?? []).map((l) => l.id);
  if (ids.length)
    fail((await supabase.from("purchase_requests").update({ status: "pendiente", order_line_id: null }).in("order_line_id", ids)).error);
  fail((await supabase.from("purchase_orders").update({ status: "cancelado" }).eq("id", orderId)).error);
}

// ── Ajustes ─────────────────────────────────────────────────────────────

/** Historial de movimientos (salidas, entradas por compra y ajustes), lo más nuevo primero. */
export async function getMovements(limit = 500, since?: string): Promise<InventoryMovement[]> {
  const supabase = await createClient();
  let query = supabase
    .from("inventory_movements")
    .select(
      "id, variant_id, kind, qty, stock_after, moved_on, created_by_name, created_at, issue_id, inventory_issues(recipient_employee_id, recipient_contractor_id, project_id, internal_use), inventory_adjustments(reason, notes), purchase_order_lines(purchase_orders(supplier_id))",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (since) query = query.gte("moved_on", since);
  const { data, error } = await query;
  fail(error);
  return (data ?? []).map((r) => {
    const issue = r.inventory_issues;
    const adj = r.inventory_adjustments;
    return {
      id: r.id,
      variantId: r.variant_id,
      kind: r.kind as InventoryMovement["kind"],
      qty: Number(r.qty),
      stockAfter: Number(r.stock_after),
      movedOn: r.moved_on,
      createdByName: r.created_by_name,
      createdAt: r.created_at,
      issueId: r.issue_id,
      issue: issue
        ? {
            employeeId: issue.recipient_employee_id,
            contractorId: issue.recipient_contractor_id,
            projectId: issue.project_id,
            internalUse: issue.internal_use as InternalUse | null,
          }
        : null,
      supplierId: r.purchase_order_lines?.purchase_orders?.supplier_id ?? null,
      adjustment: adj ? { reason: adj.reason as AdjustmentReason, notes: adj.notes } : null,
    };
  });
}

export async function registerAdjustment(reason: AdjustmentReason, notes: string | null, counted: boolean, lines: { variantId: string; qty: number }[]) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_inventory_adjustment", {
    p_reason: reason,
    p_notes: notes,
    p_counted: counted,
    p_lines: lines.map((l) => ({ variant_id: l.variantId, qty: l.qty })) as Json,
  });
  fail(error);
  return data as string;
}

/** Pedir un ajuste (Almacén sin el permiso de Ajustes): queda pendiente de aprobación. */
export async function requestAdjustment(reason: AdjustmentReason, notes: string, counted: boolean, lines: { variantId: string; qty: number }[]): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_inventory_adjustment", {
    p_reason: reason,
    p_notes: notes,
    p_counted: counted,
    p_lines: lines.map((l) => ({ variant_id: l.variantId, qty: l.qty })) as Json,
  });
  fail(error);
}

export async function reviewAdjustment(id: string, approve: boolean, note: string | null): Promise<void> {
  const supabase = await createClient();
  fail((await supabase.rpc("review_inventory_adjustment", { p_id: id, p_approve: approve, p_note: note })).error);
}

/** Los ajustes pedidos que esperan aprobación, el más viejo primero. */
export async function getPendingAdjustments(): Promise<AdjustmentRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_adjustment_requests")
    .select("id, reason, notes, lines, created_by_name, created_at")
    .eq("status", "pendiente")
    .order("created_at");
  fail(error);
  return (data ?? []).map((r) => ({
    id: r.id,
    reason: r.reason as AdjustmentReason,
    notes: r.notes,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
    lines: (r.lines as { variant_id: string; qty: number }[]).map((l) => ({ variantId: l.variant_id, qty: Number(l.qty) })),
  }));
}

// ── Herramientas (Etapa 2) ──────────────────────────────────────────────
// Prestar y devolver van por funciones de la base (lend_tools / return_tool):
// el estado de la herramienta no se cambia a mano a "prestada" ni desde ella.

/** Días sin fecha de devolución hasta que un préstamo se considera vencido. */
export const TOOL_LOAN_DEFAULT_DAYS = 7;

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function getTools(): Promise<{ tools: Tool[]; loans: ToolLoan[] }> {
  const supabase = await createClient();
  const [tools, loans] = await Promise.all([
    supabase.from("inventory_tools").select("*").order("name").order("number"),
    supabase.from("inventory_tool_loans").select("*").order("lent_on", { ascending: false }).order("created_at", { ascending: false }),
  ]);
  fail(tools.error);
  fail(loans.error);
  return {
    tools: (tools.data ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      number: t.number,
      category: t.category as ToolCategory,
      brand: t.brand,
      notes: t.notes,
      photoPath: t.photo_path,
      status: t.status as ToolStatus,
      active: t.active,
    })),
    loans: (loans.data ?? []).map((l) => ({
      id: l.id,
      toolId: l.tool_id,
      employeeId: l.recipient_employee_id,
      contractorId: l.recipient_contractor_id,
      projectId: l.project_id,
      lentOn: l.lent_on,
      dueOn: l.due_on ?? addDays(l.lent_on, TOOL_LOAN_DEFAULT_DAYS),
      hasDueDate: l.due_on != null,
      returnedOn: l.returned_on,
      returnCondition: l.return_condition as ToolCondition | null,
      notes: l.notes,
      returnNotes: l.return_notes,
      lentByName: l.created_by_name,
      returnedByName: l.returned_by_name,
    })),
  };
}

export interface ToolInput {
  name: string;
  number: number | null;
  category: ToolCategory;
  brand: string | null;
  notes: string | null;
  /** Solo entre los que no son "prestada" (eso lo mueven prestar/devolver). */
  status: Exclude<ToolStatus, "prestada">;
  active: boolean;
}

function toolRow(input: ToolInput) {
  return {
    name: input.name.trim(),
    number: input.number,
    category: input.category,
    brand: input.brand?.trim() || null,
    notes: input.notes?.trim() || null,
    active: input.active,
  };
}

const duplicateTool = (error: { code?: string; message: string } | null) =>
  error?.code === "23505" ? { message: "Ya hay una herramienta con ese nombre y número." } : error;

export async function createTool(input: ToolInput): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("inventory_tools").insert({ ...toolRow(input), status: input.status }).select("id").single();
  fail(duplicateTool(error));
  return data!.id;
}

/** El estado solo se toca si no está prestada (una prestada se devuelve). */
export async function updateTool(id: string, input: ToolInput, currentStatus: ToolStatus): Promise<void> {
  const supabase = await createClient();
  const patch = currentStatus === "prestada" ? toolRow(input) : { ...toolRow(input), status: input.status };
  fail(duplicateTool((await supabase.from("inventory_tools").update(patch).eq("id", id)).error));
}

export async function setToolPhoto(id: string, path: string | null): Promise<void> {
  const supabase = await createClient();
  fail((await supabase.from("inventory_tools").update({ photo_path: path }).eq("id", id)).error);
}

export interface LendInput {
  toolIds: string[];
  recipient: { kind: "empleado" | "contratista"; id: string };
  projectId: string | null;
  dueOn: string | null;
  notes: string | null;
}

export async function lendTools(input: LendInput): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lend_tools", {
    p_tool_ids: input.toolIds,
    p_employee_id: input.recipient.kind === "empleado" ? input.recipient.id : null,
    p_contractor_id: input.recipient.kind === "contratista" ? input.recipient.id : null,
    p_project_id: input.projectId,
    p_due_on: input.dueOn,
    p_notes: input.notes,
  });
  fail(error);
  return data ?? 0;
}

export async function returnTool(loanId: string, condition: ToolCondition, notes: string | null, returnedOn: string | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("return_tool", { p_loan_id: loanId, p_condition: condition, p_notes: notes, p_returned_on: returnedOn });
  fail(error);
}

/** Herramientas y envases que tiene por devolver una persona (o todos). */
export async function getPendingReturns(recipient?: { kind: "empleado" | "contratista"; id: string }): Promise<PendingReturn[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("inventory_pending_returns", {
    p_employee_id: recipient?.kind === "empleado" ? recipient.id : null,
    p_contractor_id: recipient?.kind === "contratista" ? recipient.id : null,
  });
  fail(error);
  return (data ?? []).map((r) => ({
    kind: r.kind as PendingReturn["kind"],
    id: r.id,
    name: r.name,
    photoPath: r.photo_path,
    employeeId: r.employee_id,
    contractorId: r.contractor_id,
    person: r.person,
    since: r.since,
    dueOn: r.due_on,
    overdue: r.overdue,
    qty: Number(r.qty),
    unit: r.unit,
    project: r.project,
  }));
}

/** Envases devueltos (las líneas de salida de productos devolvibles). */
export async function returnContainers(movementIds: string[]): Promise<void> {
  if (movementIds.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.from("inventory_container_returns").upsert(
    movementIds.map((id) => ({ movement_id: id })),
    { onConflict: "movement_id", ignoreDuplicates: true },
  );
  fail(error);
}
