import { requireModule } from "@/lib/auth/dal";
import { getPaintColorHistory, getPaintColors, getTallerPainters, getTallerProjects, getVeneerTypes, getWorkOrders, withProjectNames } from "@/services/taller";
import { ColorsPage } from "./colors-page";
import { tallerTabsFor } from "../tabs-access";

// Taller → Historial de colores: el catálogo oficial (lista del proveedor) con dónde se ha usado cada color, y las
// muestras de pintura pedidas.
export const dynamic = "force-dynamic";

export default async function TallerColoresPage() {
  const profile = await requireModule("taller");
  const [orders, projects, painters, veneers, catalog, uses, tabs] = await Promise.all([
    getWorkOrders({ kind: "muestra" }),
    getTallerProjects(),
    getTallerPainters(),
    getVeneerTypes(),
    getPaintColors().catch(() => []),
    getPaintColorHistory().catch(() => []),
    tallerTabsFor(profile),
  ]);
  return <ColorsPage orders={withProjectNames(orders, projects)} painters={painters} veneers={veneers} catalog={catalog} uses={uses} tabs={tabs} />;
}
