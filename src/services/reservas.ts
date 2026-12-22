import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MaterialReserve, OrderReserveUse } from "@/types/reservas";

/**
 * Reservas de material: tableros comprados por adelantado a un proveedor que se usan en las órdenes de producción.
 * Permiso Diseño, Proyectos o Contratistas (la RLS lo exige igual). Lo que queda se calcula con lo usado en órdenes;
 * la base no deja pasar del saldo.
 */

const num = (v: unknown) => (v == null ? 0 : Number(v));

/** Los nombres de los proveedores (por la función de la orden: no pide el permiso del Directorio). */
async function supplierNames(): Promise<Map<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("production_supplier_picks");
  return new Map((data ?? []).map((s) => [s.id, s.name]));
}

export async function getReserves(): Promise<MaterialReserve[]> {
  const supabase = await createClient();
  const [reserves, lines, projects, uses, suppliers] = await Promise.all([
    supabase.from("material_reserves").select("*").order("reserved_on", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("material_reserve_lines").select("*").order("sort_order").order("created_at"),
    supabase.rpc("material_reserve_project_names"),
    supabase.rpc("material_reserve_use_list"),
    supplierNames().catch(() => new Map<string, string>()),
  ]);
  if (reserves.error) throw new Error(reserves.error.message);
  if (lines.error) throw new Error(lines.error.message);
  const supplierName = suppliers;
  const usesByLine = new Map<string, { orderId: string; orderNumber: number; orderCode: string; projectName: string; quantity: number }[]>();
  for (const u of uses.data ?? []) {
    usesByLine.set(u.line_id, [...(usesByLine.get(u.line_id) ?? []), { orderId: u.order_id, orderNumber: u.order_number, orderCode: u.order_code, projectName: u.project_name, quantity: num(u.quantity) }]);
  }
  return (reserves.data ?? []).map((r) => ({
    id: r.id,
    supplierId: r.supplier_id,
    supplierName: supplierName.get(r.supplier_id) ?? "—",
    reservedOn: r.reserved_on,
    expiresOn: r.expires_on,
    reference: r.reference,
    notes: r.notes,
    createdAt: r.created_at,
    projects: (projects.data ?? []).filter((p) => p.reserve_id === r.id).map((p) => ({ id: p.project_id, name: p.name })),
    lines: (lines.data ?? [])
      .filter((l) => l.reserve_id === r.id)
      .map((l) => {
        const lineUses = usesByLine.get(l.id) ?? [];
        const used = lineUses.reduce((t, u) => t + u.quantity, 0);
        return {
          id: l.id,
          board: l.board,
          thicknessMm: num(l.thickness_mm),
          quantity: num(l.quantity),
          unitCostCents: l.unit_cost_cents,
          used,
          remaining: Math.max(0, num(l.quantity) - used),
          uses: lineUses,
        };
      }),
  }));
}

/** Los nombres de tablero ya usados (para sugerir al escribir y que se escriban siempre igual). */
export async function getBoardNames(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("material_reserve_lines").select("board");
  return [...new Set((data ?? []).map((r) => r.board.trim()))].sort((a, b) => a.localeCompare(b));
}

export type ReserveInput = {
  supplierId: string;
  reservedOn: string;
  expiresOn: string | null;
  reference: string | null;
  notes: string | null;
  projectIds: string[];
  lines: { id: string | null; board: string; thicknessMm: number; quantity: number; unitCostCents: number }[];
};

/** Crea o cambia una reserva con sus proyectos y tableros. Un tablero ya usado no se puede quitar. */
export async function saveReserve(id: string | null, input: ReserveInput): Promise<string> {
  const supabase = await createClient();
  const row = { supplier_id: input.supplierId, reserved_on: input.reservedOn, expires_on: input.expiresOn, reference: input.reference, notes: input.notes, updated_at: new Date().toISOString() };
  let reserveId = id;
  if (reserveId) {
    const { error } = await supabase.from("material_reserves").update(row).eq("id", reserveId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await supabase.from("material_reserves").insert(row).select("id").single();
    if (error) throw new Error(error.message);
    reserveId = data.id;
  }

  // Proyectos: se reemplazan.
  const del = await supabase.from("material_reserve_projects").delete().eq("reserve_id", reserveId);
  if (del.error) throw new Error(del.error.message);
  if (input.projectIds.length) {
    const ins = await supabase.from("material_reserve_projects").insert(input.projectIds.map((project_id) => ({ reserve_id: reserveId!, project_id })));
    if (ins.error) throw new Error(ins.error.message);
  }

  // Tableros: los que ya estaban se actualizan, los nuevos se agregan y los que se quitaron se borran (si no se usaron).
  const { data: existing } = await supabase.from("material_reserve_lines").select("id").eq("reserve_id", reserveId);
  const keep = new Set(input.lines.map((l) => l.id).filter(Boolean));
  const removed = (existing ?? []).map((l) => l.id).filter((x) => !keep.has(x));
  if (removed.length) {
    const r = await supabase.from("material_reserve_lines").delete().in("id", removed);
    if (r.error) throw new Error(r.error.code === "23503" ? "Un tablero que quitaste ya se usó en una orden: no se puede quitar." : r.error.message);
  }
  for (const [i, l] of input.lines.entries()) {
    const line = { board: l.board.trim(), thickness_mm: l.thicknessMm, quantity: l.quantity, unit_cost_cents: l.unitCostCents, sort_order: i };
    const r = l.id
      ? await supabase.from("material_reserve_lines").update(line).eq("id", l.id).eq("reserve_id", reserveId)
      : await supabase.from("material_reserve_lines").insert({ ...line, reserve_id: reserveId });
    if (r.error) throw new Error(r.error.message);
  }
  return reserveId!;
}

export async function deleteReserve(id: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("material_reserves").delete().eq("id", id);
  if (error) throw new Error(error.code === "23503" ? "Esta reserva ya se usó en órdenes de producción: no se puede borrar." : error.message);
}

// ── En la orden ──

export async function getOrderReserveUses(orderId: string): Promise<OrderReserveUse[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("production_order_reserve_uses")
    .select("id, line_id, quantity, unit_cost_cents, material_reserve_lines(board, thickness_mm, reserve_id, material_reserves(supplier_id, reference))")
    .eq("order_id", orderId)
    .order("created_at");
  if (error) throw new Error(error.message);
  const names = await supplierNames().catch(() => new Map<string, string>());
  type Row = {
    id: string;
    line_id: string;
    quantity: number;
    unit_cost_cents: number;
    material_reserve_lines: { board: string; thickness_mm: number; reserve_id: string; material_reserves: { supplier_id: string; reference: string | null } | null } | null;
  };
  return ((data ?? []) as unknown as Row[]).map((u) => ({
    id: u.id,
    lineId: u.line_id,
    reserveId: u.material_reserve_lines?.reserve_id ?? "",
    supplierId: u.material_reserve_lines?.material_reserves?.supplier_id ?? "",
    supplierName: names.get(u.material_reserve_lines?.material_reserves?.supplier_id ?? "") ?? "—",
    reference: u.material_reserve_lines?.material_reserves?.reference ?? null,
    board: u.material_reserve_lines?.board ?? "—",
    thicknessMm: num(u.material_reserve_lines?.thickness_mm),
    quantity: num(u.quantity),
    unitCostCents: u.unit_cost_cents,
  }));
}

/** Usa tableros de reservas en la orden (suma a lo que ya usaba de ese tablero). La base no deja pasar del saldo. */
export async function takeFromReserves(orderId: string, picks: { lineId: string; quantity: number }[]): Promise<void> {
  const supabase = await createClient();
  const ids = picks.map((p) => p.lineId);
  const [{ data: lines, error: le }, { data: current }] = await Promise.all([
    supabase.from("material_reserve_lines").select("id, unit_cost_cents").in("id", ids),
    supabase.from("production_order_reserve_uses").select("id, line_id, quantity").eq("order_id", orderId).in("line_id", ids),
  ]);
  if (le) throw new Error(le.message);
  const cost = new Map((lines ?? []).map((l) => [l.id, l.unit_cost_cents]));
  for (const p of picks) {
    if (!cost.has(p.lineId)) throw new Error("Ese tablero ya no está en la reserva.");
    const prev = (current ?? []).find((c) => c.line_id === p.lineId);
    const r = prev
      ? await supabase.from("production_order_reserve_uses").update({ quantity: num(prev.quantity) + p.quantity }).eq("id", prev.id)
      : await supabase.from("production_order_reserve_uses").insert({ order_id: orderId, line_id: p.lineId, quantity: p.quantity, unit_cost_cents: cost.get(p.lineId) ?? 0 });
    if (r.error) throw new Error(r.error.message);
  }
}

export async function removeReserveUse(useId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("production_order_reserve_uses").delete().eq("id", useId);
  if (error) throw new Error(error.message);
}

export async function reserveUseOrderId(useId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("production_order_reserve_uses").select("order_id").eq("id", useId).maybeSingle();
  return data?.order_id ?? null;
}

/** Los proyectos activos para escoger (para qué proyectos es la reserva). Cada quien ve los suyos (RLS). */
export async function getReserveProjectOptions(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("id, name").eq("status", "ACTIVE").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((p) => ({ id: p.id, name: p.name }));
}
