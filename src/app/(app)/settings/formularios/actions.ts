"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/dal";
import { checklistPoints, type Checklists } from "@/lib/produccion/flow";
import { saveDocumentSetting } from "@/services/settings";

/** Guarda los checklists de las autorizaciones a pintura y a embalaje. */
export async function saveChecklistsAction(input: Checklists): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  const clean: Checklists = { pintura: String(input.pintura).trim(), embalaje: String(input.embalaje).trim() };
  if (!checklistPoints(clean.pintura).length || !checklistPoints(clean.embalaje).length) return { ok: false, error: "Deja al menos un punto en cada checklist." };
  try {
    await saveDocumentSetting("checklists", clean);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error" };
  }
  revalidatePath("/settings/formularios");
  revalidatePath("/taller/produccion");
  return { ok: true };
}
