import "server-only";

import type { Json } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/notifications/push";
import type { CashBox, CashCategory, CashExpense, CashExpenseInput, CashPhoto, CashReplenishment, CashTwin } from "@/types/caja";

/**
 * Caja menuda. Lectura con la sesión del usuario (la RLS deja ver su caja, o todas con «caja_reponer»); lo que se
 * escribe pasa por funciones de la base que revisan el permiso (petty_cash_add_expense, _delete_expense, _replenish).
 */

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

const photosOf = (j: Json): CashPhoto[] =>
  Array.isArray(j)
    ? j.flatMap((p) => {
        const o = p as Record<string, unknown> | null;
        return o && typeof o.id === "string" ? [{ id: o.id, name: typeof o.name === "string" ? o.name : "foto", mimeType: typeof o.mimeType === "string" ? o.mimeType : null }] : [];
      })
    : [];

/** Las cajas que el usuario ve, con su saldo, el período abierto y el historial. */
export async function getCashBoxes(): Promise<CashBox[]> {
  const supabase = await createClient();
  const { data: boxes, error } = await supabase.from("petty_cash_boxes").select("*").eq("active", true).order("sort_order");
  fail(error);
  if (!boxes?.length) return [];
  const ids = boxes.map((b) => b.id);
  const { data: entries, error: e2 } = await supabase
    .from("petty_cash_entries")
    .select("*, projects(name)")
    .in("box_id", ids)
    .order("created_at", { ascending: false });
  fail(e2);
  // El nombre de quien maneja cada caja (por su correo).
  const emails = boxes.map((b) => b.holder_email.toLowerCase());
  const { data: people } = await adminClient().from("profiles").select("email, full_name").in("email", emails);
  const holder = new Map((people ?? []).map((p) => [p.email.toLowerCase(), p.full_name?.trim() || null]));

  type E = (typeof entries extends (infer R)[] | null ? R : never) & { projects: { name: string } | null };
  const rows = (entries ?? []) as E[];
  const expense = (r: E): CashExpense => ({
    id: r.id,
    amountCents: r.amount_cents,
    category: r.category as CashCategory,
    description: r.description ?? "",
    projectId: r.project_id,
    projectName: r.projects?.name ?? null,
    photos: photosOf(r.photos),
    spentOn: r.spent_on,
    createdBy: r.created_by,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
  });

  return boxes.map((b) => {
    const mine = rows.filter((r) => r.box_id === b.id);
    const balance = mine.reduce((s, r) => s + (r.kind === "gasto" ? -r.amount_cents : r.amount_cents), 0);
    const history: CashReplenishment[] = mine
      .filter((r) => r.kind === "reposicion")
      .map((r) => {
        const diff = mine.find((x) => x.kind === "diferencia" && x.replenishment_id === r.id);
        return {
          id: r.id,
          at: r.created_at,
          byName: r.created_by_name,
          countedCents: r.counted_cents ?? 0,
          differenceCents: diff?.amount_cents ?? 0,
          differenceLabel: diff?.description ?? null,
          amountCents: r.amount_cents,
          note: r.description,
          expenses: mine.filter((x) => x.kind === "gasto" && x.replenishment_id === r.id).map(expense),
        };
      });
    return {
      id: b.id,
      name: b.name,
      holderEmail: b.holder_email,
      holderName: holder.get(b.holder_email.toLowerCase()) ?? null,
      fundCents: b.fund_cents,
      alertCents: b.alert_cents,
      balanceCents: balance,
      open: mine.filter((r) => r.kind === "gasto" && !r.replenishment_id).map(expense),
      history,
    };
  });
}

/** Proyectos activos para escoger en un gasto (solo nombre: quien maneja la caja puede no tener Proyectos). */
export async function getCashProjects(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await adminClient().from("projects").select("id, name").eq("status", "ACTIVE").order("name");
  fail(error);
  return data ?? [];
}

export async function addExpense(boxId: string, input: CashExpenseInput): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("petty_cash_add_expense", {
    p_box: boxId,
    p_amount_cents: input.amountCents,
    p_category: input.category,
    p_description: input.description,
    p_project: input.projectId,
    p_photos: input.photos as unknown as Json,
    p_spent_on: input.spentOn,
  });
  fail(error);
  return data as string;
}

/** Borra un gasto del período abierto; devuelve sus fotos (para mandarlas a la papelera de Drive). */
export async function deleteExpense(id: string): Promise<CashPhoto[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("petty_cash_delete_expense", { p_id: id });
  fail(error);
  return photosOf(data as Json);
}

/** Repone la caja; devuelve el id de la reposición. */
export async function replenish(boxId: string, countedCents: number, amountCents: number, note: string | null): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("petty_cash_replenish", { p_box: boxId, p_counted_cents: countedCents, p_amount_cents: amountCents, p_note: note });
  fail(error);
  return data as string;
}

/** La caja (si el usuario la ve) y su carpeta de Drive guardada. */
export async function getBoxForUpload(boxId: string): Promise<{ id: string; name: string; folderId: string | null } | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("petty_cash_boxes").select("id, name, drive_folder_id").eq("id", boxId).maybeSingle();
  return data ? { id: data.id, name: data.name, folderId: data.drive_folder_id } : null;
}

export async function setBoxFolder(boxId: string, folderId: string): Promise<void> {
  const { error } = await adminClient().from("petty_cash_boxes").update({ drive_folder_id: folderId }).eq("id", boxId);
  fail(error);
}

/** El gasto de esta caja que ya usa alguna de estas fotos (el primero que se anotó). */
export async function findExpenseWithPhotos(boxId: string, photoIds: string[]): Promise<CashTwin | null> {
  const supabase = await createClient();
  const found = await Promise.all(
    photoIds.map(async (id) => {
      const { data, error } = await supabase
        .from("petty_cash_entries")
        .select("amount_cents, description, created_at")
        .eq("box_id", boxId)
        .filter("photos", "cs", JSON.stringify([{ id }]))
        .limit(1);
      fail(error);
      return data ?? [];
    }),
  );
  const first = found.flat().sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  return first ? { amountCents: first.amount_cents, description: first.description ?? "", createdAt: first.created_at } : null;
}

/** ¿Es la foto de un gasto de una caja que el usuario ve? (para abrirla desde la app). */
export async function isCashPhoto(driveFileId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("petty_cash_entries").select("id").filter("photos", "cs", JSON.stringify([{ id: driveFileId }])).limit(1);
  return !!data?.length;
}
