import "server-only";

import type { Profile } from "@/lib/auth/dal";
import { myTallerKinds } from "@/services/recepcion";
import type { TallerTab } from "./taller-tabs";

/**
 * Qué pestañas de Taller ve cada quien. Trabajos y Colores: quien tiene alguna categoría de trabajo (CNC, muestras) o
 * sin límite. Recepción: categoría «recepcion» o sin límite. El admin, todas.
 */
export async function tallerTabsFor(profile: Profile): Promise<TallerTab[]> {
  const kinds = profile.role === "admin" ? null : await myTallerKinds();
  const work = !kinds || kinds.some((k) => k !== "recepcion");
  const reception = !kinds || kinds.includes("recepcion");
  return [...(work ? (["trabajos"] as const) : []), ...(reception ? (["recepcion"] as const) : []), ...(work ? (["colores"] as const) : [])];
}
