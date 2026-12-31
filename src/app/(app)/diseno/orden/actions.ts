"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { requireAnyModule } from "@/lib/auth/dal";
import { hasModule } from "@/lib/auth/modules";
import { driveEnabled, ensureSubfolders, getItem as getDriveItem, listFolder, renameItem, startUpload, trashItem } from "@/lib/google/drive";
import { orderMissing, supplierCounts } from "@/lib/produccion/missing";
import * as diseno from "@/services/diseno";
import * as produccion from "@/services/produccion";
import * as reservas from "@/services/reservas";
import { getOrderAfterDesign } from "@/services/order-shop";
import type { ReceptionDelivery } from "@/types/recepcion";
import type { ShopState } from "@/types/taller-produccion";
import {
  EDITABLE_ORDER_STATUSES,
  ORDER_FILE_KINDS,
  SUPPLY_KINDS,
  type MaterialLine,
  type OrderFileKind,
  type ProductionOrder,
  type SupplyKind,
} from "@/types/produccion";
import { ITEM_FILE_MAX } from "@/types/diseno";
import { ensureProjectFolderAction } from "@/app/(app)/drive-actions";
import { projectPath } from "@/app/(app)/proyectos/paths";
import { orderPath } from "./paths";
import { checkProjectDriveFile } from "../drive-check";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { syncCalendar } from "@/lib/google/calendar";

// Orden de producción · armarla y enviarla a revisión. Permiso Diseño, Proyectos o Contratistas (la RLS lo repite).

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

const access = () => requireAnyModule("diseno", "proyectos", "contratistas");

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await fn();
    // Los avisos de la orden (por revisar, aprobada, por corregir) salen ya: celular y correo.
    await dispatchNotices();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

function revalidate(o: { id: string; projectId: string }) {
  revalidatePath("/diseno");
  revalidatePath(projectPath(o.projectId));
  revalidatePath(orderPath(o.id));
}

/** La orden, si todavía se puede editar (borrador o por corregir). */
async function editable(orderId: string): Promise<ProductionOrder> {
  const o = await produccion.getOrder(orderId);
  if (!o) throw new Error("La orden ya no existe.");
  if (!EDITABLE_ORDER_STATUSES.includes(o.status)) throw new Error("La orden está en revisión: retírala de revisión para cambiarla.");
  return o;
}

/** Ítems que pueden entrar: del proyecto, aprobados y que no estén ya en otra orden. */
async function checkItems(projectId: string, itemIds: string[]) {
  const [items, orders] = await Promise.all([diseno.getProjectItems(projectId), produccion.getOrderSummaries({ projectId })]);
  const taken = new Set(orders.flatMap((o) => o.itemIds));
  for (const id of itemIds) {
    const it = items.find((i) => i.id === id);
    if (!it) throw new Error("Uno de los ítems no es de este proyecto.");
    if (it.stage !== "aprobado") throw new Error(`«${it.name}» todavía no está aprobado.`);
    if (taken.has(id)) throw new Error(`«${it.name}» ya está en otra orden.`);
  }
}

export async function createOrderAction(projectId: string, itemIds: string[]): Promise<Result<string>> {
  await access();
  if (itemIds.length === 0) return { ok: false, error: "Escoge al menos un ítem." };
  const res = await run(async () => {
    await checkItems(projectId, itemIds);
    return produccion.createOrder(projectId, itemIds);
  });
  if (res.ok) revalidate({ id: res.data, projectId });
  return res;
}

export async function addOrderItemsAction(orderId: string, itemIds: string[]): Promise<Result> {
  await access();
  const res = await run(async () => {
    const o = await editable(orderId);
    await checkItems(o.projectId, itemIds);
    await produccion.addOrderItems(orderId, itemIds);
    revalidate(o);
    return null;
  });
  return res;
}

export async function removeOrderItemAction(orderId: string, itemId: string): Promise<Result> {
  await access();
  return run(async () => {
    const o = await editable(orderId);
    await produccion.removeOrderItem(orderId, itemId);
    revalidate(o);
    return null;
  });
}

/** «No aplica» en herrajes: el proyecto no lleva (así no se escapa montarlos). */
export async function setOrderNoHardwareAction(orderId: string, value: boolean): Promise<Result> {
  await access();
  return run(async () => {
    const o = await editable(orderId);
    await produccion.setOrderNoHardware(orderId, value);
    revalidate(o);
    return null;
  });
}

/** Enviar a revisión: solo si no falta nada obligatorio. */
export async function sendOrderAction(orderId: string): Promise<Result> {
  await access();
  return run(async () => {
    const o = await editable(orderId);
    const missing = orderMissing({ itemCount: o.items.length, fileKinds: o.files.map((f) => f.kind), laborCount: o.labor.length, hardwareOk: o.noHardware || o.hardware.length > 0, ...supplierCounts(o) });
    if (missing.length) throw new Error("A la orden todavía le falta algo: revisa la lista de arriba.");
    await produccion.setOrderStatus(orderId, "en_revision");
    revalidate(o);
    return null;
  });
}

/** Retirar de revisión para cambiar algo (vuelve a borrador). */
export async function withdrawOrderAction(orderId: string): Promise<Result> {
  await access();
  return run(async () => {
    const o = await produccion.getOrder(orderId);
    if (!o) throw new Error("La orden ya no existe.");
    if (o.status !== "en_revision") throw new Error("La orden no está en revisión.");
    await produccion.setOrderStatus(orderId, "borrador");
    revalidate(o);
    return null;
  });
}

export async function deleteOrderAction(orderId: string): Promise<Result<string>> {
  await access();
  return run(async () => {
    const o = await editable(orderId);
    const files = await produccion.deleteOrder(orderId);
    if (driveEnabled()) await Promise.all(files.map((f) => trashItem(f).catch(() => undefined)));
    revalidate(o);
    return o.projectId;
  });
}

// ── Documentos ──

/**
 * La carpeta de la orden en Drive: proyecto → ORDEN DE PRODUCCION → OP-001 (su código, como en la app, los correos y
 * el calendario). Las de antes se llamaban «ORDEN 1»: si existe con ese nombre, se le cambia al código.
 */
async function orderFolder(o: { projectId: string; number: number; code: string }): Promise<string> {
  if (!driveEnabled()) throw new Error("Drive no está conectado (faltan las variables en Vercel).");
  const project = await ensureProjectFolderAction(o.projectId);
  if (!project.ok) throw new Error(project.error);
  const base = (await ensureSubfolders(project.data.folderId, ["ORDEN DE PRODUCCION"])).get("ORDEN DE PRODUCCION")!;
  const folders = (await listFolder(base)).filter((i) => i.isFolder);
  const current = folders.find((f) => f.name.trim().toUpperCase() === o.code.toUpperCase());
  if (current) return current.id;
  const old = folders.find((f) => f.name.trim().toUpperCase() === `ORDEN ${o.number}`);
  if (old) {
    await renameItem(old.id, o.code);
    return old.id;
  }
  return (await ensureSubfolders(base, [o.code])).get(o.code)!;
}

export async function startOrderUploadAction(orderId: string, name: string, mimeType: string, size: number): Promise<Result<string>> {
  await access();
  if (size > ITEM_FILE_MAX) return { ok: false, error: `«${name}» pesa más de 200 MB.` };
  const origin = (await headers()).get("origin");
  return run(async () => startUpload(await orderFolder(await editable(orderId)), name, mimeType, size, origin));
}

export type UploadedOrderFile = { driveFileId: string; name: string; mimeType: string | null; sizeBytes: number | null; kind: OrderFileKind; supplierRowId?: string | null };

/** La cotización va con su proveedor: el tipo y la fila tienen que cuadrar, y la fila ser de esta orden. */
function checkSupplierRow(o: ProductionOrder, kind: OrderFileKind, supplierRowId: string | null | undefined) {
  if (kind === "cotizacion_proveedor") {
    if (!supplierRowId || !o.suppliers.some((s) => s.id === supplierRowId)) throw new Error("Esa cotización no tiene su proveedor en la orden.");
  } else if (supplierRowId) throw new Error("Tipo de documento no válido.");
}

export async function addOrderFilesAction(orderId: string, files: UploadedOrderFile[]): Promise<Result> {
  await access();
  return run(async () => {
    const o = await editable(orderId);
    const folder = await orderFolder(o);
    const checked = [];
    for (const f of files) {
      if (!ORDER_FILE_KINDS.includes(f.kind)) throw new Error("Tipo de documento no válido.");
      checkSupplierRow(o, f.kind, f.supplierRowId);
      const item = await getDriveItem(f.driveFileId);
      if (item.parentId !== folder) throw new Error(`«${f.name}» no quedó en la carpeta de la orden.`);
      checked.push({ ...f, name: item.name, mimeType: item.mimeType, sizeBytes: item.size ?? f.sizeBytes });
    }
    await produccion.addOrderFiles(orderId, checked);
    revalidate(o);
    return null;
  });
}

/** Un documento escogido del Drive del proyecto (sin subirlo otra vez): al quitarlo nunca se borra de Drive. */
export async function linkOrderFileAction(orderId: string, kind: OrderFileKind, driveFileId: string, supplierRowId: string | null = null): Promise<Result> {
  await access();
  return run(async () => {
    if (!ORDER_FILE_KINDS.includes(kind)) throw new Error("Tipo de documento no válido.");
    const o = await editable(orderId);
    checkSupplierRow(o, kind, supplierRowId);
    if (o.files.some((f) => f.driveFileId === driveFileId && f.kind === kind && f.supplierRowId === supplierRowId)) return null;
    const drive = await checkProjectDriveFile(o.projectId, driveFileId);
    await produccion.addOrderFiles(orderId, [{ kind, driveFileId, name: drive.name, mimeType: drive.mimeType, sizeBytes: drive.size, linked: true, supplierRowId }]);
    revalidate(o);
    return null;
  });
}

export async function removeOrderFileAction(fileId: string): Promise<Result> {
  await access();
  return run(async () => {
    const orderId = await produccion.orderIdOf("production_order_files", fileId);
    if (!orderId) throw new Error("El archivo ya no existe.");
    const o = await editable(orderId);
    const driveId = await produccion.removeOrderFile(fileId);
    if (driveId && driveEnabled()) await trashItem(driveId).catch(() => undefined);
    revalidate(o);
    return null;
  });
}

// ── Mano de obra, herrajes y reserva ──

export async function addLaborLineAction(orderId: string, input: { rateId: string; itemId: string | null; quantity: number }): Promise<Result> {
  await access();
  if (!(input.quantity > 0)) return { ok: false, error: "Escribe la cantidad." };
  return run(async () => {
    const o = await editable(orderId);
    const rate = (await produccion.getLaborRateOptions()).find((r) => r.id === input.rateId);
    if (!rate) throw new Error("Esa tarifa ya no está vigente.");
    if (input.itemId && !o.items.some((i) => i.itemId === input.itemId)) throw new Error("Ese ítem no está en la orden.");
    await produccion.addLaborLine(orderId, {
      itemId: input.itemId,
      rateId: rate.id,
      contractorType: rate.contractorType,
      fase: rate.fase,
      unidad: rate.unidad,
      description: rate.descripcion,
      quantity: Math.round(input.quantity * 100) / 100,
      unitPriceCents: rate.precioCents,
    });
    revalidate(o);
    return null;
  });
}

export async function addHardwareLineAction(orderId: string, input: produccion.NewHardwareLine): Promise<Result> {
  await access();
  if (!(input.quantity > 0)) return { ok: false, error: "Escribe la cantidad." };
  return run(async () => {
    const o = await editable(orderId);
    let line: produccion.NewHardwareLine = { ...input, description: input.description.trim(), notes: input.notes?.trim() || null };
    if (input.source === "inventario") {
      const v = (await produccion.getHardwareVariantOptions()).find((h) => h.variantId === input.variantId);
      if (!v) throw new Error("Escoge el artículo del inventario.");
      line = { ...line, inventoryItemId: v.itemId, variantId: v.variantId, supplierId: null, description: [v.name, v.variant].filter(Boolean).join(" · "), unit: v.unit };
    } else {
      if (!line.description) throw new Error("Escribe qué herraje hay que comprar.");
      if (!line.supplierId) throw new Error("Escoge el proveedor de la compra especial.");
      line = { ...line, inventoryItemId: null, variantId: null };
    }
    await produccion.addHardwareLine(orderId, line);
    revalidate(o);
    return null;
  });
}

export async function addMaterialLineAction(orderId: string, input: Omit<MaterialLine, "id">): Promise<Result> {
  await access();
  if (!input.material.trim()) return { ok: false, error: "Escribe el material." };
  if (!(input.quantity > 0)) return { ok: false, error: "Escribe la cantidad." };
  return run(async () => {
    const o = await editable(orderId);
    await produccion.addMaterialLine(orderId, { material: input.material.trim(), quantity: input.quantity, unit: input.unit.trim() || "lámina", notes: input.notes?.trim() || null });
    revalidate(o);
    return null;
  });
}

export async function removeOrderLineAction(table: produccion.OrderLineTable, id: string): Promise<Result> {
  await access();
  if (!["production_order_labor", "production_order_hardware", "production_order_materials"].includes(table)) return { ok: false, error: "No válido." };
  return run(async () => {
    const orderId = await produccion.orderIdOf(table, id);
    if (!orderId) throw new Error("La línea ya no existe.");
    const o = await editable(orderId);
    await produccion.removeOrderLine(table, id);
    revalidate(o);
    return null;
  });
}

// ── Proveedores ──

type SupplierInput = { supplierId: string; supplies: SupplyKind; suppliesNote: string; amountCents: number };

async function cleanSupplier(input: SupplierInput) {
  if (!input.supplierId) throw new Error("Escoge el proveedor.");
  if (!SUPPLY_KINDS.includes(input.supplies)) throw new Error("Escoge qué provee.");
  const note = input.suppliesNote.trim() || null;
  if (input.supplies === "otro" && !note) throw new Error("Escribe qué provee.");
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) throw new Error("Escribe el monto de la cotización.");
  if (!(await produccion.getSupplierOptions()).some((s) => s.id === input.supplierId)) throw new Error("Ese proveedor no está en el Directorio.");
  return { supplierId: input.supplierId, supplies: input.supplies, suppliesNote: note, amountCents: input.amountCents };
}

/** Agregar un proveedor (devuelve su fila, para subirle la cotización enseguida). */
export async function addOrderSupplierAction(orderId: string, input: SupplierInput): Promise<Result<string>> {
  await access();
  return run(async () => {
    const o = await editable(orderId);
    const id = await produccion.addOrderSupplier(orderId, await cleanSupplier(input));
    revalidate(o);
    return id;
  });
}

export async function updateOrderSupplierAction(rowId: string, input: SupplierInput): Promise<Result> {
  await access();
  return run(async () => {
    const orderId = await produccion.orderIdOf("production_order_suppliers", rowId);
    if (!orderId) throw new Error("Ese proveedor ya no está en la orden.");
    const o = await editable(orderId);
    await produccion.updateOrderSupplier(rowId, await cleanSupplier(input));
    revalidate(o);
    return null;
  });
}

export async function removeOrderSupplierAction(rowId: string): Promise<Result> {
  await access();
  return run(async () => {
    const orderId = await produccion.orderIdOf("production_order_suppliers", rowId);
    if (!orderId) throw new Error("Ese proveedor ya no está en la orden.");
    const o = await editable(orderId);
    const files = await produccion.removeOrderSupplier(rowId);
    if (driveEnabled()) await Promise.all(files.map((f) => trashItem(f).catch(() => undefined)));
    revalidate(o);
    return null;
  });
}

/** Ya aprobada: la fecha de entrega al taller de un proveedor (con todas, la orden pasa sola a «Pedida»). */
export async function setSupplierDeliveryAction(rowId: string, date: string | null): Promise<Result> {
  await access();
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "Fecha no válida." };
  return run(async () => {
    const orderId = await produccion.orderIdOf("production_order_suppliers", rowId);
    if (!orderId) throw new Error("Ese proveedor ya no está en la orden.");
    const o = await produccion.getOrder(orderId);
    if (!o) throw new Error("La orden ya no existe.");
    if (o.status !== "aprobada" && o.status !== "pedida") throw new Error("La fecha de entrega se pone cuando la orden está aprobada.");
    await produccion.updateOrderSupplier(rowId, { deliveryDate: date });
    // La entrega va (o se mueve, o se quita) en el calendario de Google «Entregas de proveedores». Si Google falla,
    // la fecha queda guardada igual y el cron de las 7 a. m. lo vuelve a intentar.
    await syncCalendar("entregas").catch((err) => console.error("Calendario: entregas", err));
    revalidate(o);
    return null;
  });
}

// ── Revisión (quien aprueba) ──

/** Aprobar la orden o devolverla para corregir (con nota). La base lo exige igual: solo con el permiso. */
export async function reviewOrderAction(orderId: string, approve: boolean, note: string): Promise<Result> {
  const profile = await access();
  if (!hasModule(profile, "diseno_aprobar")) return { ok: false, error: "No tienes permiso para aprobar órdenes de producción." };
  if (!approve && !note.trim()) return { ok: false, error: "Escribe qué hay que corregir." };
  return run(async () => {
    const o = await produccion.getOrder(orderId);
    if (!o) throw new Error("La orden ya no existe.");
    if (o.status !== "en_revision") throw new Error("La orden ya no está en revisión.");
    await produccion.setOrderStatus(orderId, approve ? "aprobada" : "por_corregir", approve ? null : note.trim());
    revalidate(o);
    return null;
  });
}

// ── Para la ventana flotante de la orden ──

export type OrderBundle = {
  order: ProductionOrder;
  rates: Awaited<ReturnType<typeof produccion.getLaborRateOptions>>;
  hardwareItems: Awaited<ReturnType<typeof produccion.getHardwareVariantOptions>>;
  colors: Awaited<ReturnType<typeof produccion.getColorOptions>>;
  freeItems: Awaited<ReturnType<typeof diseno.getProjectItems>>;
  supplierOptions: Awaited<ReturnType<typeof produccion.getSupplierOptions>>;
  /** Entregas al taller y lo del taller (como en la página de la orden). */
  deliveries?: ReceptionDelivery[];
  shop?: ShopState;
  canApprove: boolean;
  /** Puede «Volver a editar» una orden en revisión: la diseñadora (quien no aprueba, o quien la hizo). */
  canWithdraw: boolean;
};

/** Todo lo que la ventana de la orden necesita: la orden, las tarifas, el inventario, los colores y los ítems libres. */
export async function getOrderBundleAction(orderId: string): Promise<Result<OrderBundle>> {
  const profile = await access();
  return run(async () => {
    const order = await produccion.getOrder(orderId);
    if (!order) throw new Error("Esa orden ya no existe.");
    const [rates, hardwareItems, colors, items, orders, supplierOptions, after] = await Promise.all([
      produccion.getLaborRateOptions().catch(() => []),
      produccion.getHardwareVariantOptions().catch(() => []),
      produccion.getColorOptions(order.projectId).catch(() => []),
      diseno.getProjectItems(order.projectId).catch(() => []),
      produccion.getOrderSummaries({ projectId: order.projectId }).catch(() => []),
      produccion.getSupplierOptions().catch(() => []),
      getOrderAfterDesign(order),
    ]);
    const taken = new Set(orders.flatMap((o) => o.itemIds));
    return {
      order,
      ...after,
      rates,
      hardwareItems,
      colors,
      freeItems: items.filter((i) => i.stage === "aprobado" && !taken.has(i.id)),
      supplierOptions,
      canApprove: hasModule(profile, "diseno_aprobar"),
      // La diseñadora, quien la hizo y el admin (que puede todo).
      canWithdraw: profile.role === "admin" || !hasModule(profile, "diseno_aprobar") || order.createdBy === profile.id,
    };
  });
}

// ── Tableros de reserva ──

/** Usar tableros de reservas en la orden (se descuentan al momento; la base no deja pasar del saldo). */
export async function takeFromReservesAction(orderId: string, picks: { lineId: string; quantity: number }[]): Promise<Result> {
  await access();
  const clean = picks.filter((p) => p.quantity > 0).map((p) => ({ lineId: p.lineId, quantity: Math.round(p.quantity * 100) / 100 }));
  if (clean.length === 0) return { ok: false, error: "Escribe cuántos tableros vas a usar." };
  return run(async () => {
    const o = await editable(orderId);
    await reservas.takeFromReserves(orderId, clean);
    revalidate(o);
    revalidatePath("/diseno/reservas");
    return null;
  });
}

/** Devolver a la reserva lo que la orden usaba de un tablero. */
export async function returnReserveUseAction(useId: string): Promise<Result> {
  await access();
  return run(async () => {
    const orderId = await reservas.reserveUseOrderId(useId);
    if (!orderId) throw new Error("Ese tablero ya no está en la orden.");
    const o = await editable(orderId);
    await reservas.removeReserveUse(useId);
    revalidate(o);
    revalidatePath("/diseno/reservas");
    return null;
  });
}
