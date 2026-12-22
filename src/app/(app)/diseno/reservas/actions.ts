"use server";

import { revalidatePath } from "next/cache";

import { requireAnyModule } from "@/lib/auth/dal";
import * as reservas from "@/services/reservas";
import { getSupplierOptions } from "@/services/produccion";
import { THICKNESSES_MM } from "@/types/reservas";

// Reservas de material. Permiso Diseño, Proyectos o Contratistas (la RLS lo repite).

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };
const access = () => requireAnyModule("diseno", "proyectos", "contratistas");

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
}

export async function saveReserveAction(id: string | null, input: reservas.ReserveInput): Promise<Result<string>> {
  await access();
  return run(async () => {
    if (!(await getSupplierOptions()).some((s) => s.id === input.supplierId)) throw new Error("Escoge el proveedor.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.reservedOn)) throw new Error("Escribe la fecha.");
    if (input.expiresOn && (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiresOn) || input.expiresOn < input.reservedOn)) throw new Error("El vencimiento no puede ser antes de la fecha de la reserva.");
    const lines = input.lines.map((l) => ({ ...l, board: l.board.replace(/\s+/g, " ").trim() }));
    if (lines.length === 0) throw new Error("Agrega al menos un tablero.");
    for (const l of lines) {
      if (!l.board) throw new Error("A un tablero le falta el nombre.");
      if (!(THICKNESSES_MM as readonly number[]).includes(l.thicknessMm)) throw new Error(`Escoge el espesor de «${l.board}».`);
      if (!(l.quantity > 0)) throw new Error(`Escribe la cantidad de «${l.board}».`);
      if (!Number.isInteger(l.unitCostCents) || l.unitCostCents < 0) throw new Error(`Revisa el costo de «${l.board}».`);
    }
    const saved = await reservas.saveReserve(id, {
      ...input,
      reference: input.reference?.trim() || null,
      notes: input.notes?.trim() || null,
      projectIds: [...new Set(input.projectIds)],
      lines,
    });
    revalidatePath("/diseno/reservas");
    return saved;
  });
}

export async function deleteReserveAction(id: string): Promise<Result> {
  await access();
  return run(async () => {
    await reservas.deleteReserve(id);
    revalidatePath("/diseno/reservas");
    return null;
  });
}

/** Para la ventana «Usar de reserva» de la orden: las reservas con su saldo. */
export async function getReservesAction(): Promise<Result<Awaited<ReturnType<typeof reservas.getReserves>>>> {
  await access();
  return run(() => reservas.getReserves());
}
