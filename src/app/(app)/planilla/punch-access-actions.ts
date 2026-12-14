"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

import { requireModule } from "@/lib/auth/dal";
import * as punchApp from "@/services/punch-app";

// Mi espacio · el enlace personal para ponchar de cada empleado. Lo maneja quien ve la ficha completa (Planilla).

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

/** Crea (o reemplaza) el enlace: el anterior deja de servir. Devuelve la dirección completa para mandarla. */
export async function createPunchLinkAction(employeeId: string): Promise<Result<string>> {
  const profile = await requireModule("planilla");
  try {
    const token = await punchApp.createAccessLink(employeeId, profile.id);
    const h = await headers();
    const origin = h.get("origin") ?? `https://${h.get("host") ?? "admin.ebonypanama.com"}`;
    revalidatePath(`/personal/staff/empleados/${employeeId}`);
    return { ok: true, data: `${origin}/m/${token}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

export async function setPunchAccessAction(employeeId: string, active: boolean): Promise<Result> {
  await requireModule("planilla");
  try {
    await punchApp.setAccessActive(employeeId, active);
    revalidatePath(`/personal/staff/empleados/${employeeId}`);
    return { ok: true, data: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}
