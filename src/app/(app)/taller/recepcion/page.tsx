import { redirect } from "next/navigation";

import { requireModule } from "@/lib/auth/dal";
import { getReceptionOrders, myTallerKinds } from "@/services/recepcion";
import { ReceptionView } from "./reception-view";

// Taller → Recepción: lo que entregan los proveedores de cada orden de producción pedida (Héctor, Embalaje).
// Pide Taller con la categoría «recepcion» o sin límite. Ver la migración 20261207120000_recepcion_produccion.sql.
export const dynamic = "force-dynamic";

export default async function RecepcionPage() {
  const profile = await requireModule("taller");
  const kinds = profile.role === "admin" ? null : await myTallerKinds();
  if (kinds && !kinds.includes("recepcion")) redirect("/taller");
  const orders = await getReceptionOrders();
  // Quien solo recibe no tiene el tablero de Taller: sin «volver».
  const onlyReception = !!kinds && kinds.every((k) => k === "recepcion");
  return <ReceptionView orders={orders} showBack={!onlyReception} />;
}
