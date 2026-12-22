import { redirect } from "next/navigation";

import { requireModule } from "@/lib/auth/dal";
import { hasModule } from "@/lib/auth/modules";
import { myTallerKinds } from "@/services/recepcion";
import { getBoardOrders, getSupervisorOptions } from "@/services/taller-produccion";
import { ReceptionView } from "../recepcion/reception-view";
import { tallerTabsFor } from "../tabs-access";

// Taller → Producción: las órdenes de producción por etapa, desde Por recibir (Recepción, de Héctor) hasta Instalada.
// Pide Taller con la categoría «recepcion» o sin límite; mover las recibidas pide además «Supervisar producción».
// Ver las migraciones 20261207120000_recepcion_produccion.sql y 20261222120000_produccion_recorrido.sql.
export const dynamic = "force-dynamic";

export default async function ProduccionPage({ searchParams }: { searchParams: Promise<{ orden?: string }> }) {
  const profile = await requireModule("taller");
  const kinds = profile.role === "admin" ? null : await myTallerKinds();
  if (kinds && !kinds.includes("recepcion")) redirect("/taller");
  const [{ orden }, orders, tabs, supervisor] = await Promise.all([
    searchParams,
    getBoardOrders(),
    tallerTabsFor(profile),
    hasModule(profile, "taller_supervisar") ? getSupervisorOptions() : null,
  ]);
  return <ReceptionView orders={orders} tabs={tabs} supervisor={supervisor} initialOpenId={orden ?? null} />;
}
