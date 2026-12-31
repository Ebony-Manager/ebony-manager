"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { requireModule } from "@/lib/auth/dal";
import { startUpload } from "@/lib/google/drive";
import { dispatchNotices } from "@/lib/notifications/dispatch";
import { checklistPoints, nextStatus, previousStatus, type AuthorizationKind, type ProductionStatus } from "@/lib/produccion/flow";
import { checkOrderPhotos, orderSubfolder } from "@/services/order-folder";
import * as produccion from "@/services/taller-produccion";
import type { AuthorizationInput, AuthorizedItem, ProductionPerson } from "@/types/taller-produccion";
import { projectPath } from "@/app/(app)/proyectos/paths";

// Taller → Producción: mover una orden ya recibida. Pide «Supervisar producción» (jefa de taller y supervisoras). Los
// requisitos se revisan aquí contra la base, no solo en la pantalla.

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

const PHOTO_MAX = 15 * 1024 * 1024;

async function move(orderId: string, fn: (me: string, order: produccion.MovableOrder) => Promise<ProductionStatus>): Promise<Result<ProductionStatus>> {
  const profile = await requireModule("taller_supervisar");
  try {
    const order = await produccion.getMovableOrder(orderId);
    const status = await fn(profile.id, order);
    await dispatchNotices().catch(() => undefined);
    revalidatePath("/taller/produccion");
    revalidatePath(`/diseno/orden/${orderId}`);
    revalidatePath(projectPath(order.projectId));
    return { ok: true, data: status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

const following = (o: produccion.MovableOrder) => nextStatus(o.status as ProductionStatus, o.items.some((i) => i.needsPaint));

/** Pasar a «En armado» con quién arma; si ya está en armado, cambia quién arma. */
export async function assembleAction(orderId: string, people: Pick<ProductionPerson, "kind" | "id">[]): Promise<Result<ProductionStatus>> {
  return move(orderId, async (me, order) => {
    if (order.status !== "recibida" && order.status !== "en_armado") throw new Error("Esa orden no está por armar.");
    if (people.length === 0) throw new Error("Escoge quién la arma.");
    const { assemblers } = await produccion.getSupervisorOptions();
    if (people.some((p) => !assemblers.some((a) => a.kind === p.kind && a.id === p.id))) throw new Error("Esa persona ya no está activa.");
    await produccion.moveOrder(orderId, order.status, "en_armado", me, { assemblers: people });
    return "en_armado";
  });
}

/** Abre la subida de una foto de la autorización: la presentación de un ítem o el mueble que va a embalaje. */
export async function startAuthorizationUploadAction(orderId: string, folder: "PRESENTACION" | "EMBALAJE", name: string, mimeType: string, size: number): Promise<Result<string>> {
  await requireModule("taller_supervisar");
  try {
    if (folder !== "PRESENTACION" && folder !== "EMBALAJE") throw new Error("Carpeta inválida.");
    if (!mimeType.startsWith("image/")) throw new Error(`«${name}» no es una foto.`);
    if (size > PHOTO_MAX) throw new Error(`«${name}» pesa demasiado.`);
    const { status } = await produccion.getMovableOrder(orderId);
    if (status !== "en_armado" && status !== "en_pintura") throw new Error("Esa orden ya no está por autorizar.");
    const origin = (await headers()).get("origin");
    return { ok: true, data: await startUpload(await orderSubfolder(orderId, folder), name, mimeType, size, origin) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

/** Autorizar el pase a pintura o a embalaje. Sin todo lo que pide, la orden no se mueve. */
export async function authorizeAction(orderId: string, input: AuthorizationInput): Promise<Result<ProductionStatus>> {
  return move(orderId, async (me, order) => {
    const to = following(order);
    if ((order.status !== "en_armado" && order.status !== "en_pintura") || (to !== "en_pintura" && to !== "en_embalaje")) throw new Error("Esa orden ya no está por autorizar.");
    const kind: AuthorizationKind = to === "en_pintura" ? "pintura" : "embalaje";
    const options = await produccion.getSupervisorOptions();

    const points = checklistPoints(options.checklists[kind]);
    if (points.length !== input.checklist.length || points.some((p, i) => p !== input.checklist[i])) throw new Error("Marca todos los puntos del checklist. Si acaba de cambiar, vuelve a abrir la autorización.");
    if (!(kind === "pintura" ? options.painters : options.employees).some((p) => p.id === input.receivedById)) throw new Error("Escoge quién lo recibe.");
    if (kind === "pintura" && !/^\d{4}-\d{2}-\d{2}$/.test(input.finalDate ?? "")) throw new Error("Pon la fecha de entrega final.");

    // La presentación se hace al salir de armado: el mueble no se vuelve a armar después de pintura.
    const presenting = order.status === "en_armado";
    const taken = presenting ? await checkOrderPhotos(orderId, "PRESENTACION", input.items.flatMap((i) => i.photos)) : [];
    const items = order.items.map((i): AuthorizedItem => {
        const given = input.items.find((x) => x.itemId === i.id);
        const paints = kind === "pintura" && i.needsPaint;
        if (paints && i.colors.length === 0) throw new Error(`Falta el color de «${i.name}».`);
        if (paints && !(Number.isInteger(given?.pieces) && given!.pieces! > 0)) throw new Error(`Escribe cuántas piezas tiene «${i.name}».`);
        const photos = taken.filter((p) => given?.photos.some((g) => g.id === p.id));
        if (presenting && photos.length === 0) throw new Error(`Falta la foto de «${i.name}» presentado.`);
        return { itemId: i.id, name: i.name, area: i.area, pieces: paints ? given!.pieces : null, colors: i.colors, photos };
    });
    const photos = presenting ? [] : await checkOrderPhotos(orderId, "EMBALAJE", input.photos);
    if (!presenting && photos.length === 0) throw new Error("Toma al menos una foto del mueble terminado.");

    await produccion.moveOrder(orderId, order.status, to, me, {
      authorization: { kind, items, input: { ...input, photos, finalDate: kind === "pintura" ? input.finalDate : null, notes: input.notes?.trim() || null } },
    });
    return to;
  });
}

/** De embalaje a instalación y de instalación a instalada. */
export async function advanceAction(orderId: string): Promise<Result<ProductionStatus>> {
  return move(orderId, async (me, order) => {
    const to = following(order);
    if (to !== "en_instalacion" && to !== "instalada") throw new Error("Esa orden no se puede pasar así.");
    await produccion.moveOrder(orderId, order.status, to, me);
    return to;
  });
}

/** Devolver a la etapa anterior (se movió por error). Lo ya autorizado queda en el historial. */
export async function returnAction(orderId: string): Promise<Result<ProductionStatus>> {
  return move(orderId, async (me, order) => {
    const to = previousStatus(order.status as ProductionStatus, order.packedFrom);
    if (!to) throw new Error("Esa orden no se puede devolver.");
    // De vuelta en Recibida ya no la arma nadie: se borra quién la armaba.
    await produccion.moveOrder(orderId, order.status, to, me, to === "recibida" ? { assemblers: [] } : undefined);
    return to;
  });
}
