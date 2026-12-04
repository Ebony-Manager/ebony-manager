"use server";

import { revalidatePath } from "next/cache";

import { requireModule } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { syncOpportunityFolderName } from "@/lib/google/drive-names";
import * as ventas from "@/services/ventas";
import * as solicitudes from "@/services/sales-requests";
import { ensureOpportunityFolderAction } from "../drive-actions";
import { addProjectSubfolders, trashOpportunityFolder } from "@/services/drive-opportunity";
import { syncProjectFormsAfter } from "@/services/project-forms";
import { invoiceInAlegraAfterApproval } from "@/services/alegra-after";
import type { LostReason, Stage } from "@/types/ventas";
import { dispatchNotices } from "@/lib/notifications/dispatch";

// Ventas (Seguimiento y Clientes): todo con el permiso Cotización; la RLS
// lo repite. Devuelven { ok, error } para mostrar el error en la pantalla.

export type VentasResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<VentasResult<T>> {
  await requireModule("cotizacion");
  try {
    const data = await fn();
    revalidatePath("/cotizacion", "layout");
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

export async function createClientAction(input: ventas.ClientInput) {
  return run(() => ventas.createClientRecord(input));
}

export async function updateClientAction(id: string, input: ventas.ClientInput) {
  return run(() => ventas.updateClientRecord(id, input));
}

export async function createOpportunityAction(input: ventas.OpportunityInput) {
  return run(() => ventas.createOpportunity(input));
}

export async function updateOpportunityAction(id: string, input: ventas.OpportunityInput) {
  return run(async () => {
    await ventas.updateOpportunity(id, input);
    // Perdida: su carpeta de Drive se borra (queda 30 días en la papelera de Drive).
    if (input.stage === "perdida") await trashOpportunityFolder(id);
    // Si no, su carpeta de Drive toma el nombre nuevo.
    else await syncOpportunityFolderName(await createClient(), id);
  });
}

export async function setOpportunityStageAction(id: string, stage: Stage, lostReason: LostReason | null, lostNote: string | null) {
  return run(async () => {
    await ventas.setOpportunityStage(id, stage, lostReason, lostNote);
    if (stage === "perdida") await trashOpportunityFolder(id);
  });
}

export async function approveOpportunityAction(id: string, projectName: string | null, projectId: string | null, quoteIds: string[], designerIds: string[]) {
  return run(async () => {
    const project = await ventas.approveOpportunity(id, projectName, projectId, quoteIds, designerIds);
    // Aprobada: su carpeta recibe las subcarpetas del proyecto (medidas, sketchup…).
    await addProjectSubfolders(id);
    await syncProjectFormsAfter();
    invoiceInAlegraAfterApproval(quoteIds);
    // Proyecto aprobado (admin y quien aprueba órdenes) y asignado (la diseñadora): celular y correo.
    await dispatchNotices();
    return project;
  });
}

export async function deleteOpportunityAction(id: string) {
  return run(() => ventas.deleteOpportunity(id));
}

// Solo lectura: sin `run`, que revalida la página (una lectura no debe repintar nada).
export async function getOpportunityNotesAction(id: string): Promise<VentasResult<Awaited<ReturnType<typeof ventas.getOpportunityNotes>>>> {
  await requireModule("cotizacion");
  try {
    return { ok: true, data: await ventas.getOpportunityNotes(id) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

export async function addOpportunityNoteAction(id: string, body: string) {
  return run(() => ventas.addOpportunityNote(id, body));
}

// ── Solicitudes de cotización que llegan por correo ──

/** Formalizada: ya es la oportunidad `opportunityId` (se crea con la ventana de siempre, ya llenada). */
export async function formalizeSalesRequestAction(requestId: string, opportunityId: string) {
  return run(async () => {
    await solicitudes.markRequestFormalized(requestId, opportunityId);
    // Sus adjuntos (ya en Drive) pasan a la carpeta de la oportunidad, a INFORMACION DE CLIENTE.
    const folder = await ensureOpportunityFolderAction(opportunityId);
    return folder.ok ? await solicitudes.moveRequestFiles(requestId, folder.data.uploadTo) : 0;
  });
}

export async function discardSalesRequestAction(requestId: string, reason: string) {
  if (!reason.trim()) return { ok: false as const, error: "Escoge el motivo." };
  return run(() => solicitudes.discardSalesRequest(requestId, reason.trim()));
}

/** Traer los adjuntos del correo de una solicitud que llegó sin ellos. */
export async function fetchRequestAttachmentsAction(requestId: string) {
  return run(() => solicitudes.fetchRequestAttachments(requestId));
}
