"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/dal";
import { hasModule, isAppModule } from "@/lib/auth/modules";
import { getNotificationTypes, saveMyPushPreferences } from "@/services/notifications";

export async function saveMyPushPreferencesAction(values: Record<string, { push?: boolean }>) {
  const profile = await requireProfile();
  try {
    const types = await getNotificationTypes();
    const mine = types.filter((type) => isAppModule(type.module) && hasModule(profile, type.module));
    const allowed = new Set(mine.map((type) => type.key));
    // Los avisos del equipo son obligatorios en la app y el celular: solo un admin elige cuáles le llegan como push.
    // El correo no se elige aquí: es obligatorio y lo decide el admin para todos (Settings → Notificaciones).
    const clean = Object.fromEntries(
      Object.entries(values)
        .filter(([key]) => allowed.has(key))
        .map(([key, v]) => [key, { push: profile.role === "admin" ? v.push : undefined }]),
    );
    await saveMyPushPreferences(profile.id, clean);
    revalidatePath("/perfil/notificaciones");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Error" };
  }
}
