import "server-only";

import { createClient } from "@/lib/supabase/server";
import { mapColors } from "@/services/diseno";
import type {
  ColorOption,
  HardwareLine,
  HardwareVariantOption,
  LaborLine,
  LaborRateOption,
  MaterialLine,
  OrderFile,
  OrderFileKind,
  OrderItem,
  OrderStatus,
  OrderSummary,
  OrderSupplier,
  ProductionOrder,
  SupplierOption,
  SupplyKind,
} from "@/types/produccion";
import { DESIGN_ORDER_STATUSES } from "@/types/produccion";
import { supplierCounts } from "@/lib/produccion/missing";
import { getOrderReserveUses } from "@/services/reservas";

/**
 * Orden de producción · armarla y enviarla a revisión. Permiso Diseño, Proyectos o Contratistas (la RLS lo
 * exige igual). Las reglas de qué se puede editar en cada etapa viven en las acciones.
 */

const num = (v: unknown) => (v == null ? 0 : Number(v));

export async function getOrder(id: string): Promise<ProductionOrder | null> {
  const supabase = await createClient();
  const { data: o, error } = await supabase.from("production_orders").select("*, projects(name)").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!o) return null;
  const [items, files, labor, hardware, materials, suppliers] = await Promise.all([
    supabase
      .from("production_order_items")
      .select("item_id, color, sort_order, project_items(area, name, kind, sort_order, needs_paint, project_item_colors(id, sort_order, location, name, code, family, sample_id, created_at, hex), project_item_files(kind, drive_file_id, name, round, created_at))")
      .eq("order_id", id),
    supabase.from("production_order_files").select("*").eq("order_id", id).order("created_at"),
    supabase.from("production_order_labor").select("*").eq("order_id", id).order("created_at"),
    supabase.from("production_order_hardware").select("*").eq("order_id", id).order("created_at"),
    supabase.from("production_order_materials").select("*").eq("order_id", id).order("created_at"),
    supabase.from("production_order_suppliers").select("*").eq("order_id", id).order("created_at"),
  ]);
  for (const r of [items, files, labor, hardware, materials, suppliers]) if (r.error) throw new Error(r.error.message);
  // Los nombres del Directorio (por la función, así no hace falta el permiso del Directorio).
  const [supplierNames, reserveUses, hwStatus] = await Promise.all([
    getSupplierOptions()
      .catch(() => [])
      .then((l) => new Map(l.map((s) => [s.id, s.name]))),
    getOrderReserveUses(id).catch(() => []),
    supabase
      .rpc("order_hardware_status", { p_order: id })
      .then((r) => new Map((r.data ?? []).map((x) => [x.line_id, x]))),
  ]);

  type ItemJoin = {
    item_id: string;
    color: string | null;
    project_items: {
      area: string;
      name: string;
      kind: string;
      sort_order: number;
      needs_paint: boolean | null;
      project_item_colors: { id: string; sort_order: number; location: string | null; name: string; code: string | null; family: string | null; sample_id: string | null; created_at: string; hex: string | null }[] | null;
      project_item_files: { kind: string; drive_file_id: string; name: string; round: number; created_at: string }[] | null;
    } | null;
  };
  const orderItems: OrderItem[] = ((items.data ?? []) as unknown as ItemJoin[])
    .filter((r) => r.project_items)
    .sort((a, b) => a.project_items!.sort_order - b.project_items!.sort_order)
    .map((r) => {
      const pf = r.project_items!.project_item_files ?? [];
      // La hoja de medidas (todas) y la última presentación aprobada.
      const medidas = pf.filter((f) => f.kind === "medidas");
      const aprobada = pf.filter((f) => f.kind === "aprobada").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      return {
        itemId: r.item_id,
        area: r.project_items!.area,
        name: r.project_items!.name,
        kind: r.project_items!.kind,
        color: r.color,
        needsPaint: r.project_items!.needs_paint ?? true,
        itemColors: mapColors(r.project_items!.project_item_colors),
        files: [
          ...medidas.map((f) => ({ driveFileId: f.drive_file_id, name: f.name, kind: "medidas" as const })),
          ...(aprobada ? [{ driveFileId: aprobada.drive_file_id, name: aprobada.name, kind: "aprobada" as const }] : []),
        ],
      };
    });

  return {
    id: o.id,
    projectId: o.project_id,
    projectName: (o.projects as { name: string } | null)?.name ?? "—",
    number: o.number,
    status: o.status as OrderStatus,
    statusSince: o.status_since,
    reviewNote: o.review_note,
    code: o.code,
    noHardware: o.no_hardware,
    notes: o.notes,
    sentAt: o.sent_at,
    createdBy: o.created_by,
    createdAt: o.created_at,
    items: orderItems,
    files: (files.data ?? []).map(
      (f): OrderFile => ({
        id: f.id,
        kind: f.kind as OrderFileKind,
        driveFileId: f.drive_file_id,
        name: f.name,
        mimeType: f.mime_type,
        sizeBytes: f.size_bytes,
        createdAt: f.created_at,
        supplierRowId: f.supplier_row_id,
      }),
    ),
    labor: (labor.data ?? []).map(
      (l): LaborLine => ({
        id: l.id,
        itemId: l.item_id,
        rateId: l.rate_id,
        contractorType: l.contractor_type,
        fase: l.fase,
        unidad: l.unidad,
        description: l.description,
        quantity: num(l.quantity),
        unitPriceCents: l.unit_price_cents,
      }),
    ),
    hardware: (hardware.data ?? []).map(
      (h): HardwareLine => {
        const st = hwStatus.get(h.id);
        return {
          id: h.id,
          source: h.source === "especial" ? "especial" : "inventario",
          inventoryItemId: h.inventory_item_id,
          variantId: h.variant_id,
          reservedQty: num(h.reserved_qty),
          supplierId: h.supplier_id,
          locations: st?.locations ?? null,
          requestStatus: (st?.request_status as HardwareLine["requestStatus"]) ?? null,
          storedQty: num(st?.stored_qty),
          description: h.description,
          quantity: num(h.quantity),
          unit: h.unit,
          notes: h.notes,
        };
      },
    ),
    materials: (materials.data ?? []).map((m): MaterialLine => ({ id: m.id, material: m.material, quantity: num(m.quantity), unit: m.unit, notes: m.notes })),
    reserveUses,
    suppliers: (suppliers.data ?? []).map(
      (s): OrderSupplier => ({
        id: s.id,
        supplierId: s.supplier_id,
        supplierName: supplierNames.get(s.supplier_id) ?? "—",
        supplies: s.supplies as SupplyKind,
        suppliesNote: s.supplies_note,
        amountCents: s.amount_cents,
        deliveryDate: s.delivery_date,
      }),
    ),
  };
}

/** Las órdenes que siguen en Diseño (borrador, en revisión, por corregir), de un proyecto o de todos los activos. */
export async function getOrderSummaries(filter: { projectId?: string; inDesignOnly?: boolean } = {}): Promise<OrderSummary[]> {
  const supabase = await createClient();
  let q = supabase
    .from("production_orders")
    .select("id, project_id, number, code, status, status_since, no_hardware, production_order_hardware(id), projects!inner(name, status), production_order_items(item_id, color, project_items(name, sort_order, needs_paint, project_item_colors(name, hex, sort_order))), production_order_files(kind, supplier_row_id), production_order_labor(id), production_order_suppliers(id, delivery_date)")
    .order("status_since");
  if (filter.projectId) q = q.eq("project_id", filter.projectId);
  else q = q.eq("projects.status", "ACTIVE");
  if (filter.inDesignOnly) q = q.in("status", DESIGN_ORDER_STATUSES as OrderStatus[]);
  const [{ data, error }, names, creators] = await Promise.all([q, supabase.rpc("project_designer_names"), supabase.rpc("production_order_creators")]);
  if (error) throw new Error(error.message);
  const designers = new Map((names.data ?? []).map((r) => [r.project_id, r.names as string[]]));
  // Quien creó cada orden: es la diseñadora que se muestra en la tarjeta (no todas las del proyecto).
  const creator = new Map((creators.data ?? []).map((r) => [r.order_id, r.name]));
  type Row = {
    id: string;
    project_id: string;
    number: number;
    code: string;
    status: string;
    status_since: string;
    no_hardware: boolean;
    production_order_hardware: { id: string }[];
    projects: { name: string };
    production_order_items: {
      item_id: string;
      color: string | null;
      project_items: { name: string; sort_order: number; needs_paint: boolean | null; project_item_colors: { name: string; hex: string | null; sort_order: number }[] | null } | null;
    }[];
    production_order_files: { kind: string; supplier_row_id: string | null }[];
    production_order_labor: { id: string }[];
    production_order_suppliers: { id: string; delivery_date: string | null }[];
  };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    projectId: r.project_id,
    projectName: r.projects.name,
    number: r.number,
    code: r.code,
    status: r.status as OrderStatus,
    statusSince: r.status_since,
    itemIds: r.production_order_items.map((i) => i.item_id),
    fileKinds: r.production_order_files.map((f) => f.kind as OrderFileKind),
    laborCount: r.production_order_labor.length,
    hardwareOk: r.no_hardware || r.production_order_hardware.length > 0,
    suppliersWithDate: r.production_order_suppliers.filter((s) => s.delivery_date).length,
    items: r.production_order_items
      .filter((i) => i.project_items)
      .sort((a, b) => a.project_items!.sort_order - b.project_items!.sort_order)
      .map((i) => {
        const pi = i.project_items!;
        const colors = [...(pi.project_item_colors ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((c) => ({ name: c.name, hex: c.hex }));
        return { id: i.item_id, name: pi.name, needsPaint: pi.needs_paint ?? true, colors: colors.length ? colors : i.color?.trim() ? [{ name: i.color.trim(), hex: null }] : [] };
      }),
    ...supplierCounts({ suppliers: r.production_order_suppliers, files: r.production_order_files.map((f) => ({ supplierRowId: f.supplier_row_id })) }),
    // Solo cuenta lo que lleva pintura: a lo que no se pinta no se le pide color.
    colorsPending: r.production_order_items.filter((i) => (i.project_items?.needs_paint ?? true) && !i.color?.trim()).length,
    designers: creator.get(r.id) ? [creator.get(r.id)!] : (designers.get(r.project_id) ?? []),
  }));
}

export async function createOrder(projectId: string, itemIds: string[]): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("production_orders").insert({ project_id: projectId }).select("id").single();
  if (error) throw new Error(error.message);
  if (itemIds.length) await addOrderItems(data.id, itemIds);
  return data.id;
}

export async function addOrderItems(orderId: string, itemIds: string[]): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("production_order_items").insert(itemIds.map((item_id, i) => ({ order_id: orderId, item_id, sort_order: i })));
  if (error) throw new Error(error.code === "23505" ? "Uno de los ítems ya está en otra orden." : error.message);
}

export async function removeOrderItem(orderId: string, itemId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("production_order_items").delete().eq("order_id", orderId).eq("item_id", itemId);
  if (error) throw new Error(error.message);
}

/** «No aplica»: el proyecto no lleva herrajes. */
export async function setOrderNoHardware(id: string, value: boolean): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("production_orders").update({ no_hardware: value }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function setOrderStatus(id: string, status: OrderStatus, reviewNote?: string | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("production_orders")
    .update({ status, ...(reviewNote !== undefined ? { review_note: reviewNote } : {}) })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Borra la orden (y devuelve sus archivos de Drive, para la papelera). Sus ítems quedan libres otra vez. */
export async function deleteOrder(id: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("production_order_files").select("drive_file_id, linked").eq("order_id", id);
  const { error } = await supabase.from("production_orders").delete().eq("id", id);
  if (error) throw new Error(error.message);
  // Los escogidos de Drive son de la diseñadora: nunca se borran.
  return (data ?? []).filter((f) => !f.linked).map((f) => f.drive_file_id);
}

export async function addOrderFiles(
  orderId: string,
  files: { kind: OrderFileKind; driveFileId: string; name: string; mimeType: string | null; sizeBytes: number | null; linked?: boolean; supplierRowId?: string | null }[],
) {
  const supabase = await createClient();
  const { error } = await supabase.from("production_order_files").insert(
    files.map((f) => ({
      order_id: orderId,
      kind: f.kind,
      drive_file_id: f.driveFileId,
      name: f.name,
      mime_type: f.mimeType,
      size_bytes: f.sizeBytes,
      linked: !!f.linked,
      supplier_row_id: f.supplierRowId ?? null,
    })),
  );
  if (error) throw new Error(error.message);
}

export async function removeOrderFile(fileId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("production_order_files").select("drive_file_id, linked").eq("id", fileId).maybeSingle();
  const { error } = await supabase.from("production_order_files").delete().eq("id", fileId);
  if (error) throw new Error(error.message);
  return data && !data.linked ? data.drive_file_id : null;
}

export async function addLaborLine(orderId: string, line: Omit<LaborLine, "id">): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("production_order_labor").insert({
    order_id: orderId,
    item_id: line.itemId,
    rate_id: line.rateId,
    contractor_type: line.contractorType,
    fase: line.fase,
    unidad: line.unidad,
    description: line.description,
    quantity: line.quantity,
    unit_price_cents: line.unitPriceCents,
  });
  if (error) throw new Error(error.message);
}

export type NewHardwareLine = Pick<HardwareLine, "source" | "inventoryItemId" | "variantId" | "supplierId" | "description" | "quantity" | "unit" | "notes">;

export async function addHardwareLine(orderId: string, line: NewHardwareLine): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("production_order_hardware").insert({
    order_id: orderId,
    source: line.source,
    inventory_item_id: line.inventoryItemId,
    variant_id: line.variantId,
    supplier_id: line.supplierId,
    description: line.description,
    quantity: line.quantity,
    unit: line.unit,
    notes: line.notes,
  });
  if (error) throw new Error(error.message);
}

export async function addMaterialLine(orderId: string, line: Omit<MaterialLine, "id">): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("production_order_materials").insert({ order_id: orderId, material: line.material, quantity: line.quantity, unit: line.unit, notes: line.notes });
  if (error) throw new Error(error.message);
}

export type OrderLineTable = "production_order_labor" | "production_order_hardware" | "production_order_materials" | "production_order_suppliers";

export async function removeOrderLine(table: OrderLineTable, id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** La orden de una línea o un archivo (para validar la etapa antes de tocarlo). */
export async function orderIdOf(table: OrderLineTable | "production_order_files", id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from(table).select("order_id").eq("id", id).maybeSingle();
  return data?.order_id ?? null;
}

export async function getLaborRateOptions(): Promise<LaborRateOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("labor_rate_options");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id, contractorType: r.contractor_type, fase: r.fase, unidad: r.unidad, descripcion: r.descripcion, precioCents: r.precio_cents }));
}

/** Las variantes del inventario para escoger como herraje (herrajería primero; sin costo). */
export async function getHardwareVariantOptions(): Promise<HardwareVariantOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("hardware_variant_options");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ variantId: r.variant_id, itemId: r.item_id, name: r.name, variant: r.variant, unit: r.unit, category: r.category, stock: num(r.stock), photoPath: r.photo_path }));
}

export async function getColorOptions(projectId: string): Promise<ColorOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("color_options", { p_project: projectId });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ label: r.label, fromProject: r.from_project }));
}

// ── Proveedores de la orden ──

/** Los proveedores del Directorio para escoger (activos). */
export async function getSupplierOptions(): Promise<SupplierOption[]> {
  const supabase = await createClient();
  const picks = await supabase.rpc("production_supplier_picks");
  if (!picks.error && picks.data) {
    return picks.data.map((s) => ({ id: s.id, name: s.name, rubros: s.rubros ?? [], uses: (s.uses ?? {}) as SupplierOption["uses"] }));
  }
  // Antes de la función de los habituales: solo los nombres.
  const { data, error } = await supabase.rpc("production_supplier_options");
  if (error) throw new Error(error.message);
  return (data ?? []).map((s) => ({ id: s.id, name: s.name, rubros: [], uses: {} }));
}

export async function addOrderSupplier(
  orderId: string,
  input: { supplierId: string; supplies: SupplyKind; suppliesNote: string | null; amountCents: number },
): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("production_order_suppliers")
    .insert({ order_id: orderId, supplier_id: input.supplierId, supplies: input.supplies, supplies_note: input.suppliesNote, amount_cents: input.amountCents })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

export async function updateOrderSupplier(
  id: string,
  patch: Partial<{ supplierId: string; supplies: SupplyKind; suppliesNote: string | null; amountCents: number; deliveryDate: string | null }>,
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("production_order_suppliers")
    .update({
      ...(patch.supplierId !== undefined ? { supplier_id: patch.supplierId } : {}),
      ...(patch.supplies !== undefined ? { supplies: patch.supplies } : {}),
      ...(patch.suppliesNote !== undefined ? { supplies_note: patch.suppliesNote } : {}),
      ...(patch.amountCents !== undefined ? { amount_cents: patch.amountCents } : {}),
      ...(patch.deliveryDate !== undefined ? { delivery_date: patch.deliveryDate } : {}),
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Quita un proveedor y devuelve los archivos de Drive de su cotización (los subidos, para la papelera). */
export async function removeOrderSupplier(id: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("production_order_files").select("drive_file_id, linked").eq("supplier_row_id", id);
  const { error } = await supabase.from("production_order_suppliers").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return (data ?? []).filter((f) => !f.linked).map((f) => f.drive_file_id);
}
