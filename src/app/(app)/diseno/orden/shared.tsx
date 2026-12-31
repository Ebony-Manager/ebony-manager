"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/page-header";
import { FormSection } from "@/components/shared/form-section";
import { StatusBadge } from "@/components/shared/status-badge";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ColorSwatch } from "@/components/shared/color-swatch";
import { orderMissing, type MissingKey } from "@/lib/produccion/missing";
import { cn } from "@/lib/utils";
import { StepPath } from "@/components/shared/step-path";
import { SHOP_STATUSES } from "@/lib/produccion/flow";
import { STATUS, TONE_COLOR } from "@/lib/ui/status";
import type { OrderStatus, OrderSummary } from "@/types/produccion";
import type { ProjectItem } from "@/types/diseno";
import { createOrderAction } from "./actions";
import { orderPath } from "./paths";
import { Circle, CircleCheck, ListChecks, PaintBucket, Truck } from "lucide-react";

export type To = (k: keyof typeof strings.orden, vars?: Record<string, string | number>) => string;

export function useTo() {
  const { lang } = useLang();
  const to: To = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.orden[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, to };
}

export function OrderStatusBadge({ status, to }: { status: OrderStatus; to: To }) {
  return <StatusBadge status={`order_${status}`}>{to(`status_${status}`)}</StatusBadge>;
}

/** Lo que se revisa para enviar la orden, en el orden en que se llena. */
const CHECKS: MissingKey[] = ["items", "hoja_ruta", "despiece", "optimizacion", "proveedores", "herrajes"];

/** Lo que tiene y lo que falta para enviar la orden, como lista de chequeo (tarjeta y ventana de la orden). */
export function OrderChecklist({
  missing,
  to,
  size = "sm",
  flagged = false,
}: {
  missing: ReadonlySet<MissingKey>;
  to: To;
  /** sm: tarjeta del tablero; md: en dos o tres columnas; inline: todo en una franja que se acomoda (la orden abierta). */
  size?: "sm" | "md" | "inline";
  /** Se tocó «Enviar» con cosas pendientes: lo que falta se marca en rojo. */
  flagged?: boolean;
}) {
  return (
    <ul
      className={cn(
        size === "inline" ? "flex flex-wrap gap-x-4 gap-y-1 text-sm" : "grid grid-cols-2 gap-x-3",
        size === "md" ? "gap-y-1.5 text-sm sm:grid-cols-3" : size === "sm" && "gap-y-0.5 text-xs",
      )}
    >
      {CHECKS.map((k) => {
        const ok = !missing.has(k);
        const Icon = ok ? CircleCheck : Circle;
        return (
          <li key={k} className={cn("flex min-w-0 items-center gap-1.5", ok ? "text-muted-foreground" : flagged ? "font-medium text-destructive" : "text-foreground")}>
            <Icon className={cn("shrink-0", size === "sm" ? "size-3.5" : "size-4", ok ? "text-success" : flagged ? "text-destructive" : "text-muted-foreground")} />
            <span className="truncate">{to(`chk_${k}`)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** El recorrido de la orden (Borrador → En revisión → Aprobada → Pedida) con la etapa actual resaltada en su color. */
const DESIGN_PATH: OrderStatus[] = ["borrador", "en_revision", "aprobada", "pedida", "recibida"];
export function OrderSteps({ status, to, className }: { status: OrderStatus; to: To; className?: string }) {
  // «Por corregir» se ve en el lugar de Borrador (vuelve a la diseñadora), con su color.
  const shown = status === "por_corregir" ? "borrador" : status;
  // Ya en el taller, el recorrido que importa es el del taller.
  const ORDER_PATH = (SHOP_STATUSES as readonly string[]).includes(status) ? (["recibida", ...SHOP_STATUSES] as OrderStatus[]) : DESIGN_PATH;
  const at = ORDER_PATH.indexOf(shown);
  return (
    <StepPath
      className={className}
      current={at < 0 ? ORDER_PATH.length : at}
      steps={ORDER_PATH.map((s, k) => {
        const key = k === at ? status : s;
        return { key: s, label: to(`status_${key}`), icon: STATUS[`order_${key}`].icon, color: TONE_COLOR[STATUS[`order_${key}`].tone] };
      })}
    />
  );
}

/**
 * El cuerpo de la tarjeta de una orden (tablero de Diseño y ficha del proyecto): sus ítems uno por fila con su color a
 * la vista (cuadrito, «Por definir» o «Sin pintura») y, mientras se arma, lo que tiene y lo que falta como lista de
 * chequeo; ya aprobada, cuántos proveedores tienen fecha de entrega.
 */
export function OrderCardBody({ order, to }: { order: OrderSummary; to: To }) {
  const missing = new Set(
    orderMissing({
      itemCount: order.itemIds.length,
      fileKinds: order.fileKinds,
      laborCount: order.laborCount,
      supplierCount: order.supplierCount,
      suppliersWithoutQuote: order.suppliersWithoutQuote,
      hardwareOk: order.hardwareOk,
    }),
  );
  const building = order.status === "borrador" || order.status === "por_corregir";
  return (
    <>
      {order.items.length > 0 && (
        <ul className="flex flex-col gap-1">
          {order.items.map((i) => (
            <li key={i.id} className="flex items-center gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate text-foreground">{i.name}</span>
              {!i.needsPaint ? (
                <span className="shrink-0 text-xs text-muted-foreground">{to("no_paint")}</span>
              ) : i.colors.length === 0 ? (
                <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-warning">
                  <PaintBucket className="size-3.5" />
                  {to("color_missing")}
                </span>
              ) : (
                <span className="flex min-w-0 shrink items-center gap-1.5 text-xs text-muted-foreground">
                  {i.colors.slice(0, 3).map((c, n) => (
                    <ColorSwatch key={n} hex={c.hex} title={c.name} />
                  ))}
                  {i.colors.length === 1 && <span className="max-w-28 truncate">{i.colors[0].name}</span>}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {building && <OrderChecklist missing={missing} to={to} />}
      {(order.status === "aprobada" || order.status === "pedida") && order.supplierCount > 0 && (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Truck className="size-3.5 shrink-0" />
          {to("deliveries_n", { done: order.suppliersWithDate, n: order.supplierCount })}
        </span>
      )}
    </>
  );
}

export const itemsLabel = (to: To, n: number) => (n === 1 ? to("item_1") : to("items_n", { n }));

/** Nueva orden: escoger los ítems aprobados (sin orden) que entran y abrir la orden para seguir armándola. */
export function NewOrderDialog({
  open,
  projectId,
  freeItems,
  onClose,
  onCreated,
}: {
  open: boolean;
  projectId: string;
  freeItems: ProjectItem[];
  onClose: () => void;
  /** Abrir la orden recién creada (en su ventana flotante); si no se da, se va a su página. */
  onCreated?: (orderId: string) => void;
}) {
  const { to } = useTo();
  const router = useRouter();
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"items">();

  /* eslint-disable react-hooks/set-state-in-effect -- al abrir: todos marcados. */
  React.useEffect(() => {
    if (!open) return;
    setPicked(new Set(freeItems.map((i) => i.id)));
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate([["items", picked.size === 0, to("err_items")]])) return;
    setSaving(true);
    const res = await createOrderAction(projectId, [...picked]);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(to("created"));
    onClose();
    if (onCreated) onCreated(res.data);
    else router.push(orderPath(res.data));
  }

  const toggle = (id: string) => {
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    clear("items");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{to("new_order")}</DialogTitle>
          <DialogDescription>{to("new_order_desc")}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <FormSection icon={ListChecks} title={to("sec_items")} error={error("items")}>
            {freeItems.length === 0 ? (
              <EmptyState>{to("no_free_items")}</EmptyState>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {freeItems.map((i) => (
                  <li key={i.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm select-none">
                      <input type="checkbox" className="size-4 accent-primary" checked={picked.has(i.id)} onChange={() => toggle(i.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">{i.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{[i.area, i.kind].filter(Boolean).join(" · ")}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </FormSection>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              {to("cancel")}
            </Button>
            <Button type="submit" disabled={saving || freeItems.length === 0}>
              {saving ? to("creating") : to("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
