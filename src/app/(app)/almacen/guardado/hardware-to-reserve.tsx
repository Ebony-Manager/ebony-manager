"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { PackagePlus, Wrench } from "lucide-react";

import type { HardwareToReserve } from "@/types/almacen";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { FormSection } from "@/components/shared/form-section";
import { ListGroupHeader } from "@/components/shared/list-group-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ScrollToHash } from "@/components/shared/scroll-to-hash";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ICON } from "@/lib/ui/concepts";
import { qtyWithUnit, useTa } from "../shared";
import { reserveOrderHardwareAction } from "./actions";

/**
 * Almacén → Apartados → «Herrajes por apartar»: los herrajes del inventario de las órdenes de producción aprobadas.
 * Almacén los saca del inventario y los deja en un lugar reconocible (gaveta…); quedan en los Apartados del proyecto.
 * Si no alcanza, aparta lo que hay; lo que falta lo pide sola la solicitud automática y, cuando llega, se completa aquí.
 */
export function HardwareToReserveSection({ lines, locations }: { lines: HardwareToReserve[]; locations: string[] }) {
  const { ta, lang } = useTa();
  const [reserving, setReserving] = React.useState<HardwareToReserve | null>(null);
  if (lines.length === 0) return null;

  // Una lista por orden (en el orden en que se aprobaron).
  const orders = [...new Map(lines.map((l) => [l.orderId, l])).values()];

  return (
    <div id="apartar" className="scroll-mt-4">
      <ScrollToHash id="apartar" />
      <FormSection icon={Wrench} title={ta("hw_title")} note={ta("hw_note")}>
        <div className="flex flex-col gap-4">
          {orders.map((o) => {
            const list = lines.filter((l) => l.orderId === o.orderId);
            return (
              <div key={o.orderId} className="flex flex-col gap-2">
                <ListGroupHeader title={`${ta("hw_order", { n: o.orderNumber })} · ${o.projectName}`} count={list.length} />
                <ul className="flex flex-col gap-2">
                  {list.map((l) => {
                    const left = l.quantity - l.reservedQty;
                    const short = l.stock < left;
                    return (
                      <li key={l.lineId} className="flex items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-foreground">
                            {l.name}
                            <span className="text-sm font-normal text-muted-foreground">{` · ${qtyWithUnit(l.quantity, l.unit, lang).replace(/ /g, " ")}`}</span>
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            {l.reservedQty > 0 ? (
                              <StatusBadge status="purchase_parcial">{ta("hw_partial", { n: fmt(l.reservedQty), total: fmt(l.quantity) })}</StatusBadge>
                            ) : (
                              <StatusBadge status="purchase_pendiente">{ta("hw_pending")}</StatusBadge>
                            )}
                            {l.stock <= 0 ? (
                              <StatusBadge status="stock_out">{ta("hw_no_stock")}</StatusBadge>
                            ) : short ? (
                              <StatusBadge status="stock_low">{ta("hw_stock", { n: fmt(l.stock) })}</StatusBadge>
                            ) : null}
                            {(l.requestStatus === "pendiente" || l.requestStatus === "pedido") && (
                              <StatusBadge status={`purchase_${l.requestStatus}`}>{ta(l.requestStatus === "pedido" ? "hw_coming" : "hw_in_request")}</StatusBadge>
                            )}
                          </span>
                        </span>
                        <Button size="sm" variant="outline" className="shrink-0" disabled={l.stock <= 0} onClick={() => setReserving(l)}>
                          <PackagePlus className="size-3.5" />
                          {ta("hw_reserve")}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </FormSection>
      <ReserveDialog line={reserving} locations={locations} onClose={() => setReserving(null)} />
    </div>
  );
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** Cuánto se aparta (hasta lo que falta y lo que hay) y dónde queda. Lo que falta lo pide sola la solicitud automática. */
function ReserveDialog({ line, locations, onClose }: { line: HardwareToReserve | null; locations: string[]; onClose: () => void }) {
  const { ta, lang } = useTa();
  const [qty, setQty] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"qty" | "location">();
  const listId = React.useId();

  const left = line ? line.quantity - line.reservedQty : 0;
  const canTake = line ? Math.max(0, Math.min(left, line.stock)) : 0;

  /* eslint-disable react-hooks/set-state-in-effect -- llena al abrir. */
  React.useEffect(() => {
    if (!line) return;
    setQty(fmt(Math.max(0, Math.min(line.quantity - line.reservedQty, line.stock))));
    setLocation("");
    reset();
  }, [line, reset]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const n = Number(qty.replace(",", "."));
  const missing = Math.max(0, left - (Number.isFinite(n) ? n : 0));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!line) return;
    if (
      !validate([
        ["qty", !Number.isFinite(n) || n <= 0 || n > canTake, ta("hw_err_qty", { n: fmt(canTake) })],
        ["location", !location.trim(), ta("hw_err_location")],
      ])
    )
      return;
    setSaving(true);
    const res = await reserveOrderHardwareAction(line.lineId, n, location);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(ta("hw_saved"));
    onClose();
  }

  return (
    <Dialog open={!!line} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{ta("hw_reserve_title")}</DialogTitle>
          {line && (
            <DialogDescription>
              {line.name} · {ta("hw_order", { n: line.orderNumber })} · {line.projectName}
            </DialogDescription>
          )}
        </DialogHeader>
        {line && (
          <form className="flex flex-col gap-4" onSubmit={onSubmit}>
            <p className="text-sm text-muted-foreground">
              {ta("hw_left", { n: qtyWithUnit(left, line.unit, lang) })} · {ta("hw_in_stock", { n: qtyWithUnit(Math.max(0, line.stock), line.unit, lang) })}
            </p>
            <Field label={ta("hw_f_qty")} required error={error("qty")}>
              <Input
                inputMode="decimal"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                  clear("qty");
                }}
              />
            </Field>
            <Field label={ta("hw_f_location")} required error={error("location")} icon={ICON.location}>
              <Input
                list={listId}
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  clear("location");
                }}
                placeholder={ta("hw_f_location_ph")}
              />
            </Field>
            <datalist id={listId}>
              {locations.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            {missing > 0 && (
              <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                {ta("hw_rest_auto", { n: qtyWithUnit(missing, line.unit, lang) })}
              </p>
            )}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                {ta("cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? ta("saving") : ta("hw_reserve")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
