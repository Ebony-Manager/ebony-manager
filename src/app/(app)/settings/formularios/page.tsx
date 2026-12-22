import { requireAdmin } from "@/lib/auth/dal";
import { getTallerPainters, getVeneerTypes } from "@/services/taller";
import { getChecklists } from "@/services/settings";
import { FormulariosClient } from "./formularios-client";

// Settings → Formularios: las listas y reglas de cada formulario de la app (muestras de pintura y autorizaciones de producción).
// Solo admin; la RLS de cada tabla repite su regla.
export const dynamic = "force-dynamic";

export default async function FormulariosPage() {
  await requireAdmin();
  const [painters, veneers, checklists] = await Promise.all([getTallerPainters(), getVeneerTypes(), getChecklists()]);
  return <FormulariosClient painters={painters} veneers={veneers} checklists={checklists} />;
}
