import "server-only";

import type { Profile } from "@/lib/auth/dal";
import { myTallerKinds } from "@/services/recepcion";
import type { TallerTab } from "./taller-tabs";

/**
 * Qué pestañas de Taller ve cada quien: las áreas de trabajo (Trabajos, Recepción y las que vengan). Trabajos: quien
 * tiene alguna categoría de trabajo (CNC, muestras) o sin límite. Recepción: categoría «recepcion» o sin límite. El
 * historial de colores no es un área: es un botón arriba en Trabajos, solo para quien ve muestras.
 */
export async function tallerTabsFor(profile: Profile): Promise<TallerTab[]> {
  const kinds = profile.role === "admin" ? null : await myTallerKinds();
  const work = !kinds || kinds.some((k) => k !== "recepcion");
  const reception = !kinds || kinds.includes("recepcion");
  return [...(work ? (["trabajos"] as const) : []), ...(reception ? (["produccion"] as const) : [])];
}
