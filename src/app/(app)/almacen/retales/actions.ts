"use server";

import { revalidatePath } from "next/cache";

import { requireModule } from "@/lib/auth/dal";
import * as retales from "@/services/retales";
import type { OffcutInput } from "@/types/retales";

// Almacén → Retales: anotar uno a mano, usarlo (en qué proyecto), descartarlo o deshacerlo. Pide Almacén (la RLS lo repite).

type Result = { ok: true } | { ok: false; error: string };

async function run(fn: (user: { id: string; name: string | null }) => Promise<void>): Promise<Result> {
  const profile = await requireModule("almacen");
  try {
    await fn({ id: profile.id, name: profile.full_name?.trim() || profile.email || null });
    revalidatePath("/almacen/retales");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

export async function addOffcutAction(input: OffcutInput & { notes: string | null }): Promise<Result> {
  return run(async (user) => {
    if (!input.material.trim()) throw new Error("Escribe el material o color.");
    if (!(input.lengthMm > 0) || !(input.widthMm > 0)) throw new Error("Escribe el largo y el ancho en mm.");
    if (!Number.isInteger(input.qty) || input.qty < 1) throw new Error("La cantidad es un número entero.");
    await retales.addOffcut(input, user);
  });
}

export async function closeOffcutAction(id: string, status: "usado" | "descartado", qty: number, projectId: string | null, note: string | null): Promise<Result> {
  return run((user) => retales.closeOffcut(id, status, qty, projectId, note, user));
}

export async function reopenOffcutAction(id: string): Promise<Result> {
  return run(() => retales.reopenOffcut(id));
}

export async function deleteOffcutAction(id: string): Promise<Result> {
  return run(() => retales.deleteOffcut(id));
}
