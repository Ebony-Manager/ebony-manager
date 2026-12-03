"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/dal";
import { saveNotificationSetting } from "@/services/notifications";
import { adminClient } from "@/lib/notifications/push";

export async function saveNotificationSettingAction(key: string, input: { enabled: boolean; days: number[]; recipients: string[] | null }) {
  const me = await requireAdmin();
  try {
    await saveNotificationSetting(key, input, me.full_name || me.email);
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Error" };
  }
  revalidatePath("/settings/notificaciones");
  return { ok: true as const };
}

/** Prende o apaga el correo de un tipo de aviso (para todos) y si llega al celular por defecto. */
export async function saveNotificationTypeAction(key: string, input: { email?: boolean; defaultPush?: boolean }) {
  await requireAdmin();
  try {
    const patch = {
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.defaultPush !== undefined ? { default_push: input.defaultPush } : {}),
    };
    const { error } = await adminClient().from("notification_types").update(patch).eq("key", key);
    if (error) throw new Error(error.message);
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : "Error" };
  }
  revalidatePath("/settings/notificaciones");
  revalidatePath("/perfil/notificaciones");
  return { ok: true as const };
}
