"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { getProfile, requireAnyModule, requireModule } from "@/lib/auth/dal";
import { hasAnyModule } from "@/lib/auth/modules";
import { driveEnabled, ensureSubfolders, getItem, renameItem, startUpload } from "@/lib/google/drive";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import * as recepcion from "@/services/recepcion";
import { ISSUE_KINDS, RETALES, type IssueInput, type ReceptionInput, type ReceptionPhoto } from "@/types/recepcion";
import { projectPath } from "@/app/(app)/proyectos/paths";

// Taller → Recepción: Héctor recibe lo que mandan los proveedores de cada orden. Pide Taller con la categoría
// «recepcion» (o Taller sin límite, o admin). Escribe con la llave de servicio (ver services/recepcion.ts).

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

const PHOTO_MAX = 15 * 1024 * 1024;

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await fn();
    // Los avisos (problema en la recepción, orden recibida) salen ya: celular y correo.
    await dispatchNotices().catch(() => undefined);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

/** Quien recibe: Taller con «recepcion» o sin límite. Devuelve su perfil. */
async function receiver() {
  const profile = await requireModule("taller");
  if (profile.role !== "admin") {
    const kinds = await recepcion.myTallerKinds();
    if (kinds && !kinds.includes("recepcion")) throw new Error("No tienes permiso para recibir producción.");
  }
  return profile;
}

function revalidate(orderId: string, projectId?: string) {
  revalidatePath("/taller/recepcion");
  revalidatePath(`/diseno/orden/${orderId}`);
  if (projectId) revalidatePath(projectPath(projectId));
}

async function receivableRow(supplierRowId: string) {
  const row = await recepcion.getSupplierRow(supplierRowId);
  if (row.status !== "pedida" && row.status !== "recibida") throw new Error("Esa orden todavía no está pedida.");
  return row;
}

/** RECEPCION, dentro de la carpeta de la orden en Drive. */
async function receptionFolder(orderId: string): Promise<string> {
  if (!driveEnabled()) throw new Error("Drive no está conectado (faltan las variables en Vercel).");
  const source = await recepcion.getOrderDocFolderSource(orderId);
  if (!source) throw new Error("La orden no tiene documentos en Drive.");
  const parent = (await getItem(source)).parentId;
  if (!parent) throw new Error("No se encontró la carpeta de la orden en Drive.");
  // Las carpetas de antes se llamaban «ORDEN 1»: pasan a su código (OP-001), como se nombra la orden en todas partes.
  const folder = await getItem(parent);
  const code = await recepcion.getOrderCode(orderId);
  if (code && /^ORDEN \d+$/i.test(folder.name.trim())) await renameItem(parent, code).catch(() => undefined);
  return (await ensureSubfolders(parent, ["RECEPCION"])).get("RECEPCION")!;
}

/** Abre la subida de una foto: el navegador la manda directo a Drive. */
export async function startReceptionUploadAction(supplierRowId: string, name: string, mimeType: string, size: number): Promise<Result<string>> {
  try {
    await receiver();
    if (size > PHOTO_MAX) return { ok: false, error: `«${name}» pesa demasiado.` };
    const row = await receivableRow(supplierRowId);
    const origin = (await headers()).get("origin");
    return { ok: true, data: await startUpload(await receptionFolder(row.orderId), name, mimeType, size, origin) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

/** Revisa que cada foto de verdad esté en la carpeta RECEPCION de la orden (y toma su nombre y tipo de Drive). */
async function checkPhotos(orderId: string, photos: ReceptionPhoto[]): Promise<ReceptionPhoto[]> {
  if (!photos.length) return [];
  const folder = await receptionFolder(orderId);
  return Promise.all(
    photos.map(async (p) => {
      const item = await getItem(p.id);
      if (item.parentId !== folder) throw new Error(`«${p.name}» no quedó en la carpeta de la recepción.`);
      return { id: item.id, name: item.name, mimeType: item.mimeType };
    }),
  );
}

function checkIssues(issues: IssueInput[]) {
  for (const i of issues) {
    if (!ISSUE_KINDS.includes(i.kind)) throw new Error("Elige si falta o llegó dañada.");
    if (!i.description.trim()) throw new Error("Escribe qué falta o qué pieza llegó dañada.");
    if (i.kind === "danada" && i.photos.length === 0) throw new Error("A la pieza dañada tómale foto de la etiqueta.");
  }
}

/** Recibir (o corregir lo recibido de) un proveedor de la orden. */
export async function receiveAction(supplierRowId: string, input: ReceptionInput): Promise<Result> {
  return run(async () => {
    const me = await receiver();
    const row = await receivableRow(supplierRowId);
    if (!RETALES.includes(input.retales)) throw new Error("Indica si trajo retales.");
    if (input.retales !== "si") input = { ...input, offcuts: [] };
    for (const o of input.offcuts) {
      if (!o.material.trim()) throw new Error("Escribe el material o color de cada retal.");
      if (!(o.lengthMm > 0) || !(o.widthMm > 0)) throw new Error("Escribe el largo y el ancho de cada retal.");
      if (!Number.isInteger(o.qty) || o.qty < 1) throw new Error("La cantidad de cada retal es un número entero.");
    }
    if (!input.complete && input.issues.length === 0) throw new Error("Anota qué faltó o qué llegó dañado.");
    checkIssues(input.issues);
    const photos = await checkPhotos(row.orderId, input.photos);
    if (photos.length === 0) throw new Error("Toma al menos una foto de lo recibido o de la hoja del proveedor.");
    const issues = await Promise.all(input.issues.map(async (i) => ({ ...i, photos: await checkPhotos(row.orderId, i.photos) })));
    await recepcion.saveReception(supplierRowId, row.orderId, { ...input, photos, issues }, me.id);
    revalidate(row.orderId, row.projectId);
    return null;
  });
}

/** Anotar un problema después (ej. se nota al abrir los bultos). */
export async function addIssueAction(supplierRowId: string, issue: IssueInput): Promise<Result> {
  return run(async () => {
    const me = await receiver();
    const row = await receivableRow(supplierRowId);
    checkIssues([issue]);
    const photos = await checkPhotos(row.orderId, issue.photos);
    await recepcion.addIssues(supplierRowId, row.orderId, [{ ...issue, photos }], me.id);
    revalidate(row.orderId, row.projectId);
    return null;
  });
}

/** Llegó la reposición: el problema queda resuelto (lo marca quien recibe). */
export async function resolveIssueAction(issueId: string, note: string | null): Promise<Result> {
  return run(async () => {
    const me = await receiver();
    const issue = await recepcion.getIssue(issueId);
    if (issue.status === "resuelta") throw new Error("Ese problema ya está resuelto.");
    await recepcion.setIssueStatus(issueId, "resuelta", me.id, note);
    revalidate(issue.orderId, issue.projectId);
    return null;
  });
}

/** La diseñadora (o quien ve la orden) ya lo reclamó al proveedor. */
export async function claimIssueAction(issueId: string): Promise<Result> {
  return run(async () => {
    const me = await requireAnyModule("diseno", "proyectos", "contratistas");
    const issue = await recepcion.getIssue(issueId);
    if (issue.status !== "abierta") throw new Error("Ese problema ya fue reclamado.");
    await recepcion.setIssueStatus(issueId, "reclamada", me.id);
    revalidate(issue.orderId, issue.projectId);
    return null;
  });
}

/** Deshacer «Resuelto» (se marcó por error). Quien recibe o quien ve la orden. */
export async function reopenIssueAction(issueId: string): Promise<Result> {
  return run(async () => {
    const profile = await getProfile();
    if (!profile) throw new Error("Sin sesión.");
    const order = hasAnyModule(profile, ["diseno", "proyectos", "contratistas"]);
    const me = order ? profile : await receiver();
    const issue = await recepcion.getIssue(issueId);
    if (issue.status !== "resuelta") throw new Error("Ese problema no está resuelto.");
    await recepcion.setIssueStatus(issueId, "abierta", me.id);
    revalidate(issue.orderId, issue.projectId);
    return null;
  });
}
