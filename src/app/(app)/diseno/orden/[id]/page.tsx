import { notFound } from "next/navigation";

import { requireAnyModule } from "@/lib/auth/dal";
import { hasModule } from "@/lib/auth/modules";
import { getProjectItems } from "@/services/diseno";
import { getColorOptions, getHardwareVariantOptions, getLaborRateOptions, getOrder, getOrderSummaries, getSupplierOptions } from "@/services/produccion";
import { getReceptionState } from "@/services/recepcion";
import type { ReceptionDelivery } from "@/types/recepcion";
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
  // Entregas al taller (lo que anotó Recepción), desde que la orden está pedida.
  let deliveries: ReceptionDelivery[] | undefined;
  if (["pedida", "recibida", "en_taller"].includes(order.status)) {
    const state = await getReceptionState([order.id]).catch(() => null);
    if (state)
      deliveries = order.suppliers.map((s) => ({
        supplierRowId: s.id,
        supplierName: s.supplierName,
        supplies: s.supplies,
        suppliesNote: s.suppliesNote,
        deliveryDate: s.deliveryDate,
        reception: state.receptions.get(s.id) ?? null,
        issues: state.issues.filter((i) => i.supplierRowId === s.id),
        offcuts: [],
      }));
  }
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
      canApprove={hasModule(profile, "diseno_aprobar")}
      canWithdraw={profile.role === "admin" || !hasModule(profile, "diseno_aprobar") || order.createdBy === profile.id}
    />
  );
}
