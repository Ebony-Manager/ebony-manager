import { redirect } from "next/navigation";

import { requireModule } from "@/lib/auth/dal";
import { getReceptionOrders, myTallerKinds } from "@/services/recepcion";
import { ReceptionView } from "../recepcion/reception-view";
import { tallerTabsFor } from "../tabs-access";

// Taller → Producción: las órdenes de producción pedidas, por etapa. Por ahora Por recibir y Recibida · por armar
// (Recepción, de Héctor); vendrán armado, pintura e instalación. Pide Taller con la categoría «recepcion» o sin
// límite. Ver la migración 20261207120000_recepcion_produccion.sql.
export const dynamic = "force-dynamic";

export default async function ProduccionPage({ searchParams }: { searchParams: Promise<{ orden?: string }> }) {
  const profile = await requireModule("taller");
  const kinds = profile.role === "admin" ? null : await myTallerKinds();
  if (kinds && !kinds.includes("recepcion")) redirect("/taller");
  const [{ orden }, orders, tabs] = await Promise.all([searchParams, getReceptionOrders(), tallerTabsFor(profile)]);
  return <ReceptionView orders={orders} tabs={tabs} initialOpenId={orden ?? null} />;
}
