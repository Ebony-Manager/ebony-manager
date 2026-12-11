import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Offcut, OffcutInput, OffcutStatus } from "@/types/retales";

/** Inventario de retales (Almacén → Retales). La RLS deja leer a Almacén, Diseño, Proyectos y Taller; editar, a Almacén. */

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export async function getOffcuts(): Promise<Offcut[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_offcuts")
    .select("*, production_orders(code, projects(name)), production_order_suppliers(suppliers(name)), used_project:projects!inventory_offcuts_used_project_id_fkey(name)")
    .order("material")
    .order("created_at", { ascending: false });
  fail(error);
  type R = {
    id: string;
    material: string;
    thickness_mm: number | null;
    length_mm: number;
    width_mm: number;
    qty: number;
    notes: string | null;
    status: string;
    created_by_name: string | null;
    created_at: string;
    closed_by_name: string | null;
    closed_at: string | null;
    closed_note: string | null;
    production_orders: { code: string; projects: { name: string } | null } | null;
    production_order_suppliers: { suppliers: { name: string } | null } | null;
    used_project: { name: string } | null;
  };
  return ((data ?? []) as unknown as R[]).map((r) => ({
    id: r.id,
    material: r.material,
    thicknessMm: r.thickness_mm == null ? null : Number(r.thickness_mm),
    lengthMm: Number(r.length_mm),
    widthMm: Number(r.width_mm),
    qty: r.qty,
    notes: r.notes,
    status: r.status as OffcutStatus,
    orderCode: r.production_orders?.code ?? null,
    projectName: r.production_orders?.projects?.name ?? null,
    supplierName: r.production_order_suppliers?.suppliers?.name ?? null,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
    usedProjectName: r.used_project?.name ?? null,
    closedByName: r.closed_by_name,
    closedAt: r.closed_at,
    closedNote: r.closed_note,
  }));
}

export async function addOffcut(input: OffcutInput & { notes: string | null }, user: { id: string; name: string | null }): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("inventory_offcuts").insert({
    material: input.material.trim(),
    thickness_mm: input.thicknessMm,
    length_mm: input.lengthMm,
    width_mm: input.widthMm,
    qty: input.qty,
    notes: input.notes?.trim() || null,
    created_by: user.id,
    created_by_name: user.name,
  });
  fail(error);
}

/**
 * Usa o descarta `qty` piezas de un retal. Si son todas, el retal cambia de estado; si son menos, quedan las demás
 * disponibles y lo usado se anota aparte (con el mismo origen).
 */
export async function closeOffcut(
  id: string,
  status: "usado" | "descartado",
  qty: number,
  projectId: string | null,
  note: string | null,
  user: { id: string; name: string | null },
): Promise<void> {
  const supabase = await createClient();
  const { data: row, error } = await supabase.from("inventory_offcuts").select("*").eq("id", id).maybeSingle();
  fail(error);
  if (!row) throw new Error("Ese retal ya no existe.");
  if (row.status !== "disponible") throw new Error("Ese retal ya no está disponible.");
  if (!Number.isInteger(qty) || qty < 1 || qty > row.qty) throw new Error(`La cantidad va de 1 a ${row.qty}.`);
  const closed = {
    status,
    used_project_id: status === "usado" ? projectId : null,
    closed_by: user.id,
    closed_by_name: user.name,
    closed_at: new Date().toISOString(),
    closed_note: note?.trim() || null,
  };
  if (qty === row.qty) {
    const { error: e } = await supabase.from("inventory_offcuts").update(closed).eq("id", id).eq("status", "disponible");
    fail(e);
    return;
  }
  const { error: e1 } = await supabase.from("inventory_offcuts").update({ qty: row.qty - qty }).eq("id", id).eq("qty", row.qty);
  fail(e1);
  const { id: _id, ...rest } = row;
  void _id;
  const { error: e2 } = await supabase.from("inventory_offcuts").insert({ ...rest, qty, ...closed });
  fail(e2);
}

/** Deshacer: vuelve a estar disponible (se marcó por error). */
export async function reopenOffcut(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("inventory_offcuts")
    .update({ status: "disponible", used_project_id: null, closed_by: null, closed_by_name: null, closed_at: null, closed_note: null })
    .eq("id", id);
  fail(error);
}

export async function deleteOffcut(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("inventory_offcuts").delete().eq("id", id);
  fail(error);
}
