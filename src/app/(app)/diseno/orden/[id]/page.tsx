import { notFound } from "next/navigation";

import { requireAnyModule } from "@/lib/auth/dal";
import { hasModule } from "@/lib/auth/modules";
import { getProjectItems } from "@/services/diseno";
import { getColorOptions, getHardwareVariantOptions, getLaborRateOptions, getOrder, getOrderSummaries, getSupplierOptions } from "@/services/produccion";
import { getOrderAfterDesign } from "@/services/order-shop";
import { OrderView } from "./order-view";

// La orden de producción: se arma por partes (ítems y color, documentos, mano de obra, herrajes, reserva) y
// se envía a revisión cuando no falta nada.
export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireAnyModule("diseno", "proyectos", "contratistas");
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();
  const [rates, hardware, colors, items, orders, supplierOptions] = await Promise.all([
    getLaborRateOptions().catch(() => []),
    getHardwareVariantOptions().catch(() => []),
    getColorOptions(order.projectId).catch(() => []),
    getProjectItems(order.projectId).catch(() => []),
    getOrderSummaries({ projectId: order.projectId }).catch(() => []),
    getSupplierOptions().catch(() => []),
  ]);
  // Lo que pasó fuera de Diseño (entregas al taller y lo del taller): lo mismo que en la ventana de la orden.
  const { deliveries, shop } = await getOrderAfterDesign(order);
  const taken = new Set(orders.flatMap((o) => o.itemIds));
  const freeItems = items.filter((i) => i.stage === "aprobado" && !taken.has(i.id));
  return (
    <OrderView
      order={order}
      rates={rates}
      hardwareItems={hardware}
      colors={colors}
      freeItems={freeItems}
      supplierOptions={supplierOptions}
      deliveries={deliveries}
      shop={shop}
      canApprove={hasModule(profile, "diseno_aprobar")}
      canWithdraw={profile.role === "admin" || !hasModule(profile, "diseno_aprobar") || order.createdBy === profile.id}
    />
  );
}
