"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/dal";
import { hasModule, isAppModule } from "@/lib/auth/modules";
import { getNotificationTypes, saveMyPushPreferences } from "@/services/notifications";

export async function saveMyPushPreferencesAction(values: Record<string, { push?: boolean; email?: boolean }>) {
  const profile = await requireProfile();
  try {
    const types = await getNotificationTypes();
    const mine = types.filter((type) => isAppModule(type.module) && hasModule(profile, type.module));
    const withEmail = new Set(mine.filter((type) => type.email).map((type) => type.key));
    const allowed = new Set(mine.map((type) => type.key));
    // Los avisos del equipo son obligatorios en la app y el celular: solo un admin elige cuáles le llegan como push.
    // El correo, cada quien lo puede apagar.
    const clean = Object.fromEntries(
      Object.entries(values)
        .filter(([key]) => allowed.has(key))
        .map(([key, v]) => [key, { push: profile.role === "admin" ? v.push : undefined, email: withEmail.has(key) ? v.email : undefined }]),
    );
    await saveMyPushPreferences(profile.id, clean);
    revalidatePath("/perfil/notificaciones");
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: error instanceof Error ? error.message : "Error" };
  }
}
