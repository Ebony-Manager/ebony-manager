"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { requireModule } from "@/lib/auth/dal";
import { driveEnabled, driveRoot, ensureSubfolders, getItem, listFolder, startUpload, trashItem } from "@/lib/google/drive";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import * as caja from "@/services/caja";
import { photoTwins } from "@/lib/caja/duplicates";
import { sendReplenishmentEmail } from "@/lib/caja/replenish-email";
import { CASH_CATEGORIES, type CashExpenseInput, type CashPhoto, type CashTwin } from "@/types/caja";

// Caja menuda: quien maneja la caja anota sus gastos; quien tiene «caja_reponer» las repone. La base revisa el permiso
// de cada caja (petty_cash_*).

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

const PHOTO_MAX = 15 * 1024 * 1024;

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await fn();
    // El aviso de caja baja sale ya (celular y correo).
    await dispatchNotices().catch(() => undefined);
    revalidatePath("/caja");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

/** CAJA MENUDA / <nombre de la caja>, en la unidad compartida. Se guarda en la caja la primera vez. */
async function boxFolder(boxId: string): Promise<string> {
  const box = await caja.getBoxForUpload(boxId);
  if (!box) throw new Error("No tienes permiso para esta caja.");
  if (box.folderId) return box.folderId;
  const root = driveRoot();
  if (!driveEnabled() || !root) throw new Error("Drive no está conectado (faltan las variables en Vercel).");
  const base = (await ensureSubfolders(root, ["CAJA MENUDA"])).get("CAJA MENUDA")!;
  const name = box.name.toUpperCase();
  const folder = (await ensureSubfolders(base, [name])).get(name)!;
  await caja.setBoxFolder(boxId, folder);
  return folder;
}

/** Abre la subida de una foto del recibo: el navegador la manda directo a Drive. */
export async function startCashUploadAction(boxId: string, name: string, mimeType: string, size: number): Promise<Result<string>> {
  try {
    await requireModule("caja");
    if (size > PHOTO_MAX) return { ok: false, error: `«${name}» pesa demasiado.` };
    const origin = (await headers()).get("origin");
    return { ok: true, data: await startUpload(await boxFolder(boxId), name, mimeType, size, origin) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

async function checkPhotos(boxId: string, photos: CashPhoto[]): Promise<CashPhoto[]> {
  const folder = await boxFolder(boxId);
  return Promise.all(
    photos.map(async (p) => {
      const item = await getItem(p.id);
      if (item.parentId !== folder) throw new Error(`«${p.name}» no quedó en la carpeta de la caja.`);
      return { id: item.id, name: item.name, mimeType: item.mimeType };
    }),
  );
}

/**
 * El gasto que ya tiene la misma foto del recibo, aunque se haya subido otra vez.
 * shortcut: compara con toda la carpeta de la caja (200 archivos por consulta); si guardar se pone lento, guardar la huella en la base.
 */
async function repeatedReceipt(boxId: string, photos: CashPhoto[]): Promise<CashTwin | null> {
  const ids = photos.map((p) => p.id);
  return caja.findExpenseWithPhotos(boxId, [...ids, ...photoTwins(await listFolder(await boxFolder(boxId)), ids)]);
}

export async function addExpenseAction(boxId: string, input: CashExpenseInput): Promise<Result | { ok: false; error: string; twin: CashTwin }> {
  await requireModule("caja");
  try {
    const twin = input.photos.length ? await repeatedReceipt(boxId, input.photos) : null;
    if (twin) return { ok: false, error: "Este recibo ya está anotado.", twin };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
  return run(async () => {
    if (!CASH_CATEGORIES.includes(input.category)) throw new Error("Elige en qué fue.");
    if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) throw new Error("Escribe el monto.");
    if (!input.photos.length) throw new Error("Toma foto del recibo o de la captura.");
    const photos = await checkPhotos(boxId, input.photos);
    await caja.addExpense(boxId, { ...input, photos });
    return null;
  });
}

export async function deleteExpenseAction(id: string): Promise<Result> {
  await requireModule("caja");
  return run(async () => {
    const photos = await caja.deleteExpense(id);
    if (driveEnabled()) await Promise.all(photos.map((p) => trashItem(p.id).catch(() => undefined)));
    return null;
  });
}

/** Repone la caja y le manda el cuadro a contabilidad. Devuelve el error del correo si no salió (la reposición queda igual). */
export async function replenishAction(boxId: string, countedCents: number, amountCents: number, note: string | null): Promise<Result<{ emailError: string | null }>> {
  await requireModule("caja_reponer");
  return run(async () => {
    if (!Number.isInteger(countedCents) || countedCents < 0) throw new Error("Escribe el efectivo que hay.");
    if (!Number.isInteger(amountCents) || amountCents < 0) throw new Error("Escribe cuánto repones.");
    const id = await caja.replenish(boxId, countedCents, amountCents, note?.trim() || null);
    const sent = await sendReplenishmentEmail(id).catch((err: unknown) => ({ ok: false, error: err instanceof Error ? err.message : "Error" }));
    return { emailError: sent.ok ? null : (sent.error ?? "Error") };
  });
}
