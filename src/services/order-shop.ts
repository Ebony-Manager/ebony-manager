import "server-only";

import { PRODUCTION_STATUSES, SHOP_STATUSES } from "@/lib/produccion/flow";
import { getReceptionState } from "@/services/recepcion";
import { getShopStates } from "@/services/taller-produccion";
import type { ProductionOrder } from "@/types/produccion";
import type { ReceptionDelivery } from "@/types/recepcion";
import type { ShopState } from "@/types/taller-produccion";

/**
 * Lo que pasó con la orden fuera de Diseño: las entregas al taller (lo que anotó Recepción, desde que está pedida) y lo
 * del taller (quién arma, autorizaciones). Lo usan la página de la orden y su ventana desde el proyecto o el tablero,
 * para que las dos muestren lo mismo (Carlos, 31 dic: en la ventana no salían).
 */
export async function getOrderAfterDesign(order: ProductionOrder): Promise<{ deliveries?: ReceptionDelivery[]; shop?: ShopState }> {
  let deliveries: ReceptionDelivery[] | undefined;
  if ((PRODUCTION_STATUSES as readonly string[]).includes(order.status)) {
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
  const shop = (SHOP_STATUSES as readonly string[]).includes(order.status) ? (await getShopStates([order.id]).catch(() => null))?.get(order.id) : undefined;
  return { deliveries, shop };
}
