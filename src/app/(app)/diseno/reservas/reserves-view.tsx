"use client";

import * as React from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ChevronDown, Layers, Pencil, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { DueDate, daysUntil } from "@/components/shared/due-date";
import { ADD_BUTTON_CLASS, AddLabel, EmptyState, PAGE_CLASS, PageHeader, ShowToggle } from "@/components/shared/page-header";
import { formatDateCompact } from "@/lib/planilla/format";
import { formatCents } from "@/lib/planilla/payroll-period";
import { ICON } from "@/lib/ui/concepts";
import { cn } from "@/lib/utils";
import { orderPath } from "@/app/(app)/diseno/orden/paths";
import type { SupplierOption } from "@/types/produccion";
import { reserveTotals, type MaterialReserve } from "@/types/reservas";
import { deleteReserveAction } from "./actions";
import { ReserveDialog } from "./reserve-dialog";
import { qty, useTr } from "./shared";

/**
 * Diseño → Reservas: cada reserva con su proveedor, para qué proyectos es y cuánto le queda; al abrirla, sus tableros
 * (comprados, usados, quedan) y en qué órdenes se usaron. Las agotadas se ocultan (se ven con «Ver las agotadas»).
 */
export function ReservesView({
  reserves,
  suppliers,
  projects,
  boardNames,
}: {
  reserves: MaterialReserve[];
  suppliers: SupplierOption[];
  projects: { id: string; name: string }[];
  boardNames: string[];
}) {
  const { lang, tr } = useTr();
  const [editing, setEditing] = React.useState<MaterialReserve | "new" | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const [showUsedUp, setShowUsedUp] = React.useState(false);
  const usedUp = reserves.filter((r) => reserveTotals(r).remaining <= 0);
  const list = showUsedUp ? reserves : reserves.filter((r) => reserveTotals(r).remaining > 0);

  async function remove(id: string) {
    const res = await deleteReserveAction(id);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tr("deleted"));
  }

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        back={{ href: "/diseno", label: tr("back") }}
        title={tr("title")}
        subtitle={tr("subtitle")}
        action={
          <Button className={ADD_BUTTON_CLASS} onClick={() => setEditing("new")}>
            <Plus className="size-4" />
            <AddLabel>{tr("new")}</AddLabel>
          </Button>
        }
      />
      {usedUp.length > 0 && <ShowToggle checked={showUsedUp} onChange={setShowUsedUp} label={`${tr("show_used_up")} (${usedUp.length})`} />}

      {list.length === 0 ? (
        <EmptyState size="page" icon={Layers}>
          {tr("empty")}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((r) => {
            const t = reserveTotals(r);
            const expanded = open === r.id;
            const anyUse = r.lines.some((l) => l.used > 0);
            return (
              <li key={r.id} className={cn("rounded-lg border border-border bg-card", t.remaining <= 0 && "opacity-70")}>
                <button type="button" onClick={() => setOpen(expanded ? null : r.id)} className="flex w-full items-start gap-3 p-3 text-left transition-colors hover:bg-muted/40">
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-semibold text-foreground">{r.supplierName}</span>
                      <span className="text-xs text-muted-foreground">
                        {[formatDateCompact(lang, r.reservedOn), r.reference].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <ICON.project className="size-3.5 shrink-0" />
                      <span className="truncate">{r.projects.length ? r.projects.map((p) => p.name).join(", ") : tr("general")}</span>
                    </span>
                    {r.expiresOn && t.remaining > 0 && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {daysUntil(r.expiresOn) > 1 && tr("expires")}
                        <DueDate dueDate={r.expiresOn} verb="vence" overdueLabel={tr("storage_charged")} />
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-xs">
                    <span className={cn("font-medium", t.remaining <= 0 ? "text-muted-foreground" : "text-foreground")}>
                      {t.remaining <= 0 ? tr("used_up") : tr("remaining_of", { left: qty(t.remaining), total: qty(t.quantity) })}
                    </span>
                    <span className="tabular-nums text-muted-foreground">{formatCents(t.costCents)}</span>
                  </span>
                  <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <div className="flex flex-col gap-3 border-t border-border p-3">
                    <ul className="flex flex-col gap-1">
                      {r.lines.map((l) => (
                        <li key={l.id} className="flex flex-col gap-1 rounded-md bg-muted/50 px-2.5 py-1.5 text-sm">
                          {/* Teléfono: el tablero completo arriba y los números debajo; computadora: en una línea. */}
                          <span className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                            <span className="min-w-0 flex-1 text-foreground sm:truncate">
                              {l.board} <span className="text-muted-foreground">· {qty(l.thicknessMm)} mm</span>
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                              {tr("col_bought")} {qty(l.quantity)} · {tr("col_used")} {qty(l.used)} ·{" "}
                              <span className={cn("font-semibold", l.remaining > 0 ? "text-foreground" : "text-muted-foreground")}>
                                {tr("col_left")} {qty(l.remaining)}
                              </span>
                            </span>
                          </span>
                          {l.uses.length > 0 && (
                            <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                              {tr("used_in")}:
                              {l.uses.map((u, i) => (
                                <Link key={i} href={orderPath(u.orderId)} className="text-primary hover:underline">
                                  {u.projectName} · {u.orderCode} ({qty(u.quantity)})
                                </Link>
                              ))}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                    {r.notes && <p className="whitespace-pre-line text-xs text-muted-foreground">{r.notes}</p>}
                    <div className="flex items-center justify-between gap-2">
                      {!anyUse ? (
                        <ConfirmButton className="text-muted-foreground" label={tr("delete")} confirmLabel={tr("confirm_delete")} onConfirm={() => void remove(r.id)} />
                      ) : (
                        <span />
                      )}
                      <Button size="sm" variant="outline" onClick={() => setEditing(r)}>
                        <Pencil className="size-3.5" />
                        {tr("edit")}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ReserveDialog
        open={editing !== null}
        current={editing === "new" ? null : editing}
        suppliers={suppliers}
        projects={projects}
        boardNames={boardNames}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}
