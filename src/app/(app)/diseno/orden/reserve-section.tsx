"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ChevronDown, Plus, Undo2 } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { EmptyState } from "@/components/shared/page-header";
import { FormSection } from "@/components/shared/form-section";
import { ListGroupHeader } from "@/components/shared/list-group-header";
import { LoadingBlock } from "@/components/shared/loading-block";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { formatCents } from "@/lib/planilla/payroll-period";
import { formatDateCompact } from "@/lib/planilla/format";
import { ICON } from "@/lib/ui/concepts";
import { cn } from "@/lib/utils";
import { reserveTotals, type MaterialReserve } from "@/types/reservas";
import type { ProductionOrder } from "@/types/produccion";
import { getReservesAction } from "../reservas/actions";
import { qty, useTr } from "../reservas/shared";
import { returnReserveUseAction, takeFromReservesAction } from "./actions";

/**
 * Tableros de reserva de la orden: lo que usa de cada reserva (tablero, espesor, cantidad y costo). «Usar de reserva»
 * abre las reservas con saldo (las del proyecto primero) para escoger cuántos de cada tablero; se descuentan al
 * momento. Quitar uno lo devuelve a su reserva.
 */
export function ReserveSection({ order, editable, onChanged }: { order: ProductionOrder; editable: boolean; onChanged: () => void }) {
  const { tr } = useTr();
  const [picking, setPicking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const total = order.reserveUses.reduce((t, u) => t + Math.round(u.quantity * u.unitCostCents), 0);

  async function giveBack(id: string) {
    setBusy(true);
    const res = await returnReserveUseAction(id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    onChanged();
  }

  return (
    <FormSection
      icon={ICON.materials}
      title={tr("sec_title")}
      note={tr("sec_note")}
      action={
        editable ? (
          <Button size="sm" variant="outline" onClick={() => setPicking(true)}>
            <Plus className="size-3.5" />
            {tr("use")}
          </Button>
        ) : undefined
      }
    >
      {order.reserveUses.length === 0 ? (
        <EmptyState>{tr("no_uses")}</EmptyState>
      ) : (
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            {order.reserveUses.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">
                    {u.board} <span className="font-normal text-muted-foreground">· {qty(u.thicknessMm)} mm</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{[u.supplierName, u.reference].filter(Boolean).join(" · ")}</p>
                </div>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block font-medium text-foreground">{qty(u.quantity)}</span>
                  <span className="block text-xs text-muted-foreground">{formatCents(Math.round(u.quantity * u.unitCostCents))}</span>
                </span>
                {editable && (
                  <ConfirmButton
                    iconOnly
                    icon={Undo2}
                    label={tr("return_use")}
                    confirmLabel={tr("confirm_return")}
                    disabled={busy}
                    className="shrink-0 text-muted-foreground"
                    onConfirm={() => void giveBack(u.id)}
                  />
                )}
              </li>
            ))}
          </ul>
          <p className="text-right text-sm text-muted-foreground">
            {tr("cost_total")}: <span className="font-semibold tabular-nums text-foreground">{formatCents(total)}</span>
          </p>
        </div>
      )}
      <UseReserveDialog open={picking} order={order} onClose={() => setPicking(false)} onSaved={onChanged} />
    </FormSection>
  );
}

/** Escoger de las reservas con saldo cuántos tableros usa la orden (las del proyecto primero). */
function UseReserveDialog({ open, order, onClose, onSaved }: { open: boolean; order: ProductionOrder; onClose: () => void; onSaved: () => void }) {
  const { lang, tr } = useTr();
  const [reserves, setReserves] = React.useState<MaterialReserve[] | null>(null);
  const [picks, setPicks] = React.useState<Record<string, string>>({});
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [saving, setSaving] = React.useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- carga al abrir. */
  React.useEffect(() => {
    if (!open) return;
    setPicks({});
    setReserves(null);
    void getReservesAction().then((res) => {
      if (!res.ok) return void toast.error(res.error);
      const withStock = res.data.filter((r) => reserveTotals(r).remaining > 0);
      setReserves(withStock);
      // Las del proyecto ya abiertas: es lo más probable.
      setExpanded(new Set(withStock.filter((r) => r.projects.some((p) => p.id === order.projectId)).map((r) => r.id)));
    });
  }, [open, order.projectId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const { requestClose, dialog } = useDiscardGuard(() => Object.values(picks).some((v) => v.trim() !== ""), onClose);
  const mine = (reserves ?? []).filter((r) => r.projects.some((p) => p.id === order.projectId));
  const others = (reserves ?? []).filter((r) => !r.projects.some((p) => p.id === order.projectId));
  const lineOf = (id: string) => (reserves ?? []).flatMap((r) => r.lines).find((l) => l.id === id);

  async function save() {
    const list = Object.entries(picks)
      .map(([lineId, v]) => ({ lineId, quantity: Number(v.replace(",", ".")) }))
      .filter((p) => p.quantity > 0);
    if (list.length === 0) return void toast.error(tr("err_pick"));
    for (const p of list) {
      const l = lineOf(p.lineId);
      if (l && p.quantity > l.remaining) return void toast.error(tr("err_over", { board: l.board, n: qty(l.remaining) }));
    }
    setSaving(true);
    const res = await takeFromReservesAction(order.id, list);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tr("used_saved"));
    onSaved();
    onClose();
  }

  const group = (title: string, list: MaterialReserve[]) =>
    list.length > 0 && (
      <div className="flex flex-col gap-2">
        <ListGroupHeader title={title} count={list.length} />
        {list.map((r) => {
          const t = reserveTotals(r);
          const isOpen = expanded.has(r.id);
          return (
            <div key={r.id} className="rounded-lg border border-border bg-card">
              <button
                type="button"
                onClick={() => setExpanded((s) => (s.has(r.id) ? new Set([...s].filter((x) => x !== r.id)) : new Set([...s, r.id])))}
                className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/40"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{r.supplierName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[formatDateCompact(lang, r.reservedOn), r.reference, r.projects.length ? r.projects.map((p) => p.name).join(", ") : tr("general")].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-medium text-foreground">{tr("remaining_of", { left: qty(t.remaining), total: qty(t.quantity) })}</span>
                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <ul className="flex flex-col gap-1 border-t border-border p-2">
                  {r.lines
                    .filter((l) => l.remaining > 0)
                    .map((l) => (
                      <li key={l.id} className="flex items-center gap-3 rounded-md bg-muted/50 px-2.5 py-1.5 text-sm">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-foreground">
                            {l.board} <span className="text-muted-foreground">· {qty(l.thicknessMm)} mm</span>
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {tr("col_left")} {qty(l.remaining)} · {formatCents(l.unitCostCents)} c/u
                          </span>
                        </span>
                        <Input
                          inputMode="decimal"
                          aria-label={tr("f_quantity")}
                          className="h-9 w-20 text-right"
                          placeholder="0"
                          value={picks[l.id] ?? ""}
                          onChange={(e) => setPicks((p) => ({ ...p, [l.id]: e.target.value }))}
                        />
                      </li>
                    ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("use_title")}</DialogTitle>
          <DialogDescription>{tr("use_desc")}</DialogDescription>
        </DialogHeader>
        {reserves === null ? (
          <LoadingBlock rows={4} />
        ) : reserves.length === 0 ? (
          <EmptyState>{tr("use_none")}</EmptyState>
        ) : (
          <div className="flex flex-col gap-4">
            {group(tr("this_project"), mine)}
            {group(tr("other_reserves"), others)}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => void requestClose()}>
            {tr("cancel")}
          </Button>
          {/* Sin reservas no hay nada que guardar: el botón no aparece (en vez de quedar apagado). */}
          {!!reserves?.length && (
            <Button type="button" disabled={saving} onClick={() => void save()}>
              {saving ? tr("saving") : tr("save")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}
