"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Check, SlidersHorizontal, X } from "lucide-react";

import type { AdjustmentRequest, InventoryItem } from "@/types/almacen";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatQty } from "@/lib/almacen/inventory";
import { formatDateCompact } from "@/lib/planilla/format";
import { panamaParts } from "@/lib/attendance/app-punch";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { Field } from "../contratistas/field";
import { FormDialog } from "../planilla/form-dialog";
import { reviewAdjustmentAction } from "./actions";
import { ItemThumb, qtyWithUnit, useTa, useVariantIndex } from "./shared";

/** Los ajustes que pidió el almacén: quien tiene el permiso los aprueba o rechaza; quien los pidió ve que siguen en espera. */
export function PendingAdjustments({ requests, items, canReview }: { requests: AdjustmentRequest[]; items: InventoryItem[]; canReview: boolean }) {
  const { ta, lang } = useTa();
  const index = useVariantIndex(items);
  const [busy, setBusy] = React.useState(false);
  const [rejecting, setRejecting] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const { error, validate, clear, reset } = useFormErrors<"note">();

  async function review(id: string, approve: boolean) {
    setBusy(true);
    try {
      const res = await reviewAdjustmentAction(id, approve, approve ? null : note);
      if (!res.ok) return void toast.error(res.error);
      toast.success(ta(approve ? "adj_approved_ok" : "adj_rejected_ok"));
      setRejecting(null);
    } finally {
      setBusy(false);
    }
  }

  if (requests.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 sm:p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <SlidersHorizontal className="size-4 text-primary" />
        {ta("adj_pending")} ({requests.length})
      </h2>
      <ul className="flex flex-col gap-3">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium break-words text-foreground">{r.notes}</p>
                <p className="text-xs text-muted-foreground">
                  {[ta(`r_${r.reason}`), r.createdByName, formatDateCompact(lang, panamaParts(Date.parse(r.createdAt)).date)].filter(Boolean).join(" · ")}
                </p>
              </div>
              {!canReview && <StatusBadge status="adjustment_pending">{ta("adj_waiting")}</StatusBadge>}
            </div>
            <ul className="flex flex-col divide-y divide-border border-t border-border">
              {r.lines.map((l, i) => {
                const ref = index.get(l.variantId);
                return (
                  <li key={i} className="flex items-center gap-3 py-2.5 last:pb-0">
                    <ItemThumb path={ref?.item.photoPath ?? null} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm break-words text-foreground">{ref?.name ?? "—"}</p>
                      {ref && (
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {ta("adj_will_be")
                            .replace("{n}", formatQty(ref.variant.stockQty, lang))
                            .replace("{to}", qtyWithUnit(ref.variant.stockQty + l.qty, ref.item.unit, lang))}
                        </p>
                      )}
                    </div>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${l.qty < 0 ? "text-destructive" : "text-success"}`}>
                      {l.qty > 0 ? "+" : ""}
                      {formatQty(l.qty, lang)}
                    </span>
                  </li>
                );
              })}
            </ul>
            {canReview && (
              <div className="flex gap-2 max-sm:[&>*]:h-11 max-sm:[&>*]:flex-1">
                <ConfirmButton tone="primary" icon={Check} label={ta("adj_approve")} confirmLabel={ta("adj_approve_confirm")} disabled={busy} onConfirm={() => void review(r.id, true)} />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9"
                  disabled={busy}
                  onClick={() => {
                    setNote("");
                    reset();
                    setRejecting(r.id);
                  }}
                >
                  <X className="size-3.5" />
                  {ta("adj_reject")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <FormDialog
        open={!!rejecting}
        onOpenChange={() => setRejecting(null)}
        title={ta("adj_reject")}
        description={ta("adj_reject_desc")}
        submitLabel={ta("adj_reject")}
        submitting={busy}
        dirty={() => note.trim() !== ""}
        onSubmit={() => {
          if (rejecting && validate([["note", !note.trim(), ta("adj_why_required")]])) return review(rejecting, false);
        }}
      >
        <Field label={ta("adj_why")} required error={error("note")}>
          <Textarea
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              clear("note");
            }}
          />
        </Field>
      </FormDialog>
    </section>
  );
}
