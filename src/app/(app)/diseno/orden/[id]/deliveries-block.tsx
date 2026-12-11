"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Send, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FormSection } from "@/components/shared/form-section";
import { formatDateCompact } from "@/lib/planilla/format";
import { DueDate } from "@/components/shared/due-date";
import type { ReceptionDelivery } from "@/types/recepcion";
import { claimIssueAction } from "@/app/(app)/taller/recepcion/actions";
import { DeliveryStateBadge, IssueCard, useRt } from "@/app/(app)/taller/recepcion/reception-shared";
import { ReceptionSummary, useSupplyLabel } from "@/app/(app)/taller/recepcion/reception-view";

/**
 * «Entregas al taller» en la orden pedida: lo que Recepción (Héctor) anotó de cada proveedor y sus problemas. La
 * diseñadora marca «Ya lo reclamé» cuando le reclama al proveedor; Recepción lo marca resuelto cuando llega la reposición.
 */
export function DeliveriesBlock({ deliveries }: { deliveries: ReceptionDelivery[] }) {
  const { lang, rt } = useRt();
  const supply = useSupplyLabel();
  const [busy, setBusy] = React.useState<string | null>(null);

  const claim = async (id: string) => {
    setBusy(id);
    const res = await claimIssueAction(id);
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success(rt("claimed_ok"));
  };

  return (
    <FormSection icon={Truck} title={rt("block_title")} note={rt("block_hint")}>
      <div className="flex flex-col gap-3">
        {deliveries.map((d) => (
          <div key={d.supplierRowId} className="flex flex-col gap-3 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">{d.supplierName}</p>
                <p className="text-sm text-muted-foreground">
                  {supply(d)}
                  {/* ui-allow: ya recibida o sin fecha: la fecha prometida tal cual */}
                  {(d.reception || !d.deliveryDate) && <span className="whitespace-nowrap">{` · ${d.deliveryDate ? rt("promised", { date: formatDateCompact(lang, d.deliveryDate) }) : rt("no_date")}`}</span>}
                </p>
                {/* Por recibir: la misma pieza de la fecha límite que Recepción y Taller (Carlos, 11 dic). */}
                {!d.reception && d.deliveryDate && (
                  <div className="mt-1.5 flex text-xs text-muted-foreground">
                    <DueDate dueDate={d.deliveryDate} gender="f" />
                  </div>
                )}
              </div>
              <DeliveryStateBadge delivery={d} rt={rt} />
            </div>
            <ReceptionSummary delivery={d} rt={rt} />
            {d.issues.map((i) => (
              <IssueCard
                key={i.id}
                issue={i}
                rt={rt}
                actions={
                  i.status === "abierta" ? (
                    <Button size="sm" variant="outline" disabled={busy === i.id} onClick={() => void claim(i.id)}>
                      <Send className="size-4" />
                      {rt("claim")}
                    </Button>
                  ) : undefined
                }
              />
            ))}
          </div>
        ))}
      </div>
    </FormSection>
  );
}
