import { requireAnyModule } from "@/lib/auth/dal";
import { hasModule } from "@/lib/auth/modules";
import { getWarehouseProjects } from "@/services/almacen";
import { getOffcuts } from "@/services/retales";
import { OffcutsView } from "./offcuts-view";

// Almacén → Retales: los retales que mandan los proveedores de corte (los anota Héctor al recibir la orden) y los que
// Almacén anota a mano, para aprovecharlos en otro trabajo. Lo ven Almacén, Diseño y Proyectos; lo edita Almacén.
export const dynamic = "force-dynamic";

export default async function RetalesPage() {
  const profile = await requireAnyModule("almacen", "diseno", "proyectos");
  const [offcuts, projects] = await Promise.all([getOffcuts(), getWarehouseProjects().catch(() => [])]);
  return <OffcutsView offcuts={offcuts} projects={projects.filter((p) => p.active)} canEdit={hasModule(profile, "almacen")} />;
}
