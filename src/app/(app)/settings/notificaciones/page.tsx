import { requireAdmin } from "@/lib/auth/dal";
import { getAppUsers } from "@/services/app-users";
import { getNotificationSettings, getNotificationTypes } from "@/services/notifications";
import { NotificacionesClient } from "./notificaciones-client";

// Settings → Notificaciones: el catálogo de todos los avisos de la app (a quién
// le llega cada uno y por dónde: buzón, celular, correo) y los resúmenes por
// correo (el resumen diario del Almacén).
// Solo admin; la RLS repite la regla.
export const dynamic = "force-dynamic";

export default async function NotificacionesPage() {
  await requireAdmin();
  const [settings, users, types] = await Promise.all([getNotificationSettings(), getAppUsers(), getNotificationTypes()]);
  return <NotificacionesClient settings={settings} users={users} types={types} />;
}
