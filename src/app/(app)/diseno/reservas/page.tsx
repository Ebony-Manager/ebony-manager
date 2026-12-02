import { requireAnyModule } from "@/lib/auth/dal";
import { getBoardNames, getReserveProjectOptions, getReserves } from "@/services/reservas";
import { getSupplierOptions } from "@/services/produccion";
import { ReservesView } from "./reserves-view";

// Diseño → Reservas de material: tableros comprados por adelantado (por proveedor, para uno o varios proyectos) que se
// usan en las órdenes de producción. Ver la migración 20261203120000_reservas_material.sql.
export const dynamic = "force-dynamic";

export default async function ReservasPage() {
  await requireAnyModule("diseno", "proyectos", "contratistas");
  const [reserves, suppliers, projects, boardNames] = await Promise.all([
    getReserves(),
    getSupplierOptions().catch(() => []),
    getReserveProjectOptions().catch(() => []),
    getBoardNames().catch(() => []),
  ]);
  return <ReservesView reserves={reserves} suppliers={suppliers} projects={projects} boardNames={boardNames} />;
}
