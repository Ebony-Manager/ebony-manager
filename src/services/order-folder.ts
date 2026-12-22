import "server-only";

import { driveEnabled, ensureSubfolders, getItem, renameItem } from "@/lib/google/drive";
import { getOrderCode, getOrderDocFolderSource } from "@/services/recepcion";
import type { ReceptionPhoto } from "@/types/recepcion";

/** Las subcarpetas de fotos de una orden en Drive: lo recibido, el mueble presentado y el pase a embalaje. */
export type OrderPhotoFolder = "RECEPCION" | "PRESENTACION" | "EMBALAJE";

/** La subcarpeta, dentro de la carpeta de la orden en Drive (la crea si falta). */
export async function orderSubfolder(orderId: string, name: OrderPhotoFolder): Promise<string> {
  if (!driveEnabled()) throw new Error("Drive no está conectado (faltan las variables en Vercel).");
  const source = await getOrderDocFolderSource(orderId);
  if (!source) throw new Error("La orden no tiene documentos en Drive.");
  const parent = (await getItem(source)).parentId;
  if (!parent) throw new Error("No se encontró la carpeta de la orden en Drive.");
  // Las carpetas de antes se llamaban «ORDEN 1»: pasan a su código (OP-001), como se nombra la orden en todas partes.
  const folder = await getItem(parent);
  const code = await getOrderCode(orderId);
  if (code && /^ORDEN \d+$/i.test(folder.name.trim())) await renameItem(parent, code).catch(() => undefined);
  return (await ensureSubfolders(parent, [name])).get(name)!;
}

/** Revisa que cada foto de verdad esté en esa subcarpeta de la orden (y toma su nombre y tipo de Drive). */
export async function checkOrderPhotos(orderId: string, name: OrderPhotoFolder, photos: ReceptionPhoto[]): Promise<ReceptionPhoto[]> {
  if (!photos.length) return [];
  const folder = await orderSubfolder(orderId, name);
  return Promise.all(
    photos.map(async (p) => {
      const item = await getItem(p.id);
      if (item.parentId !== folder) throw new Error(`«${p.name}» no quedó en la carpeta de la orden.`);
      return { id: item.id, name: item.name, mimeType: item.mimeType };
    }),
  );
}
