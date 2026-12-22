"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { FormSection } from "@/components/shared/form-section";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { formatCents } from "@/lib/planilla/payroll-period";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { ICON } from "@/lib/ui/concepts";
import { cn } from "@/lib/utils";
import { habitualSuppliers, type SupplierOption } from "@/types/produccion";
import { THICKNESSES_MM, type MaterialReserve } from "@/types/reservas";
import { saveReserveAction } from "./actions";
import { qty, useTr } from "./shared";

type LineDraft = { key: string; id: string | null; board: string; thickness: string; quantity: string; cost: string; used: number };

const newLine = (): LineDraft => ({ key: Math.random().toString(36).slice(2), id: null, board: "", thickness: "18", quantity: "", cost: "", used: 0 });
const toNumber = (s: string) => Number(s.replace(/[$,\s]/g, ""));

/** Nueva reserva o cambiarla: proveedor, fecha, factura, para qué proyectos y sus tableros (nombre, espesor, cantidad, costo). */
export function ReserveDialog({
  open,
  current,
  suppliers,
  projects,
  boardNames,
  onClose,
}: {
  open: boolean;
  current: MaterialReserve | null;
  suppliers: SupplierOption[];
  projects: { id: string; name: string }[];
  boardNames: string[];
  onClose: () => void;
}) {
  const { tr } = useTr();
  const router = useRouter();
  const [supplierId, setSupplierId] = React.useState("");
  const [date, setDate] = React.useState("");
  const [expires, setExpires] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [projectIds, setProjectIds] = React.useState<string[]>([]);
  const [lines, setLines] = React.useState<LineDraft[]>([newLine()]);
  const [saving, setSaving] = React.useState(false);
  const [baseline, setBaseline] = React.useState("");
  const { error, validate, clear, reset } = useFormErrors<"supplier" | "date" | "expires" | "lines">();
  const listId = React.useId();

  /* eslint-disable react-hooks/set-state-in-effect -- llena al abrir. */
  React.useEffect(() => {
    if (!open) return;
    const s = current?.supplierId ?? "";
    const d = current?.reservedOn ?? todayInPanama();
    const ls = current
      ? current.lines.map((l) => ({ key: l.id, id: l.id, board: l.board, thickness: String(l.thicknessMm), quantity: qty(l.quantity), cost: (l.unitCostCents / 100).toFixed(2), used: l.used }))
      : [newLine()];
    setSupplierId(s);
    setDate(d);
    setExpires(current?.expiresOn ?? "");
    setReference(current?.reference ?? "");
    setNotes(current?.notes ?? "");
    setProjectIds(current?.projects.map((p) => p.id) ?? []);
    setLines(ls);
    setBaseline(JSON.stringify([s, d, current?.expiresOn ?? "", current?.reference ?? "", current?.notes ?? "", current?.projects.map((p) => p.id) ?? [], ls]));
    reset();
  }, [open, current, reset]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const changed = baseline !== JSON.stringify([supplierId, date, expires, reference, notes, projectIds, lines]);
  const { requestClose, dialog } = useDiscardGuard(() => changed, onClose);
  const habitual = habitualSuppliers(suppliers, "corte_canteo");
  const total = lines.reduce((t, l) => t + Math.round((toNumber(l.quantity) || 0) * Math.round((toNumber(l.cost) || 0) * 100)), 0);
  const setLine = (key: string, patch: Partial<LineDraft>) => {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    clear("lines");
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const badLine = lines.some((l) => !l.board.trim() || !(toNumber(l.quantity) > 0) || !(toNumber(l.cost) >= 0) || l.cost.trim() === "" || toNumber(l.quantity) < l.used);
    if (
      !validate([
        ["supplier", !supplierId, tr("err_supplier")],
        ["date", !date, tr("err_date")],
        ["expires", !!expires && expires < date, tr("err_expires")],
        ["lines", lines.length === 0 || badLine, tr("err_boards")],
      ])
    )
      return;
    setSaving(true);
    const res = await saveReserveAction(current?.id ?? null, {
      supplierId,
      reservedOn: date,
      expiresOn: expires || null,
      reference: reference || null,
      notes: notes || null,
      projectIds,
      lines: lines.map((l) => ({ id: l.id, board: l.board, thicknessMm: Number(l.thickness), quantity: toNumber(l.quantity), unitCostCents: Math.round(toNumber(l.cost) * 100) })),
    });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tr("saved"));
    router.refresh();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && void requestClose()}>
      <DialogContent className="max-h-[92vh] max-w-[min(96vw,44rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{current ? tr("edit") : tr("new")}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <Field label={tr("f_supplier")} required error={error("supplier")}>
            <div className="flex flex-col gap-2">
              {/* Los de madera y láminas del Directorio, a un toque; los demás en la lista. */}
              {habitual.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {habitual.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={supplierId === o.id}
                      onClick={() => {
                        setSupplierId(o.id);
                        clear("supplier");
                      }}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                        supplierId === o.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted/40",
                      )}
                    >
                      {o.name}
                    </button>
                  ))}
                </div>
              )}
              <Select
                value={habitual.some((o) => o.id === supplierId) ? undefined : supplierId || undefined}
                onValueChange={(v) => {
                  setSupplierId(v);
                  clear("supplier");
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={habitual.length ? tr("f_supplier_other") : tr("f_supplier_ph")} />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </Field>
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2">
            <Field label={tr("f_date")} required error={error("date")} icon={ICON.date}>
              <Input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  clear("date");
                }}
              />
            </Field>
            <Field label={tr("f_expires")} hint={tr("f_expires_hint")} error={error("expires")} icon={ICON.date}>
              <Input
                type="date"
                value={expires}
                onChange={(e) => {
                  setExpires(e.target.value);
                  clear("expires");
                }}
              />
            </Field>
            <Field label={tr("f_reference")} className="min-[480px]:col-span-2">
              <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder={tr("f_reference_ph")} />
            </Field>
          </div>
          <Field label={tr("f_projects")} hint={tr("f_projects_hint")}>
            <div className="flex flex-col gap-2">
              {projectIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {projectIds.map((id) => (
                    <span key={id} className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 py-1 pr-1 pl-2.5 text-xs font-medium text-foreground">
                      {projects.find((p) => p.id === id)?.name ?? "—"}
                      <button type="button" aria-label={tr("cancel")} className="rounded p-0.5 text-muted-foreground hover:bg-muted" onClick={() => setProjectIds((ids) => ids.filter((x) => x !== id))}>
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <Select value="" onValueChange={(v) => setProjectIds((ids) => (ids.includes(v) ? ids : [...ids, v]))}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={tr("f_projects_add")} />
                </SelectTrigger>
                <SelectContent>
                  {projects
                    .filter((p) => !projectIds.includes(p.id))
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </Field>

          <FormSection
            icon={ICON.materials}
            title={tr("f_boards")}
            error={error("lines")}
            action={
              <Button type="button" size="sm" variant="outline" onClick={() => setLines((ls) => [...ls, newLine()])}>
                <Plus className="size-3.5" />
                {tr("add_board")}
              </Button>
            }
          >
            <datalist id={listId}>
              {boardNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <ul className="flex flex-col gap-2">
              {lines.map((l) => (
                <li key={l.key} className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-[minmax(0,1fr)_6rem_5.5rem_7rem_auto] sm:items-end">
                  <Field label={tr("f_board")} required className="col-span-2 sm:col-span-1">
                    <Input list={listId} value={l.board} onChange={(e) => setLine(l.key, { board: e.target.value })} placeholder={tr("f_board_ph")} />
                  </Field>
                  <Field label={tr("f_thickness")} required>
                    <Select value={l.thickness} onValueChange={(v) => setLine(l.key, { thickness: v })}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {THICKNESSES_MM.map((t) => (
                          <SelectItem key={t} value={String(t)}>
                            {t} mm
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label={tr("f_quantity")} required hint={l.used > 0 ? `${tr("col_used")}: ${qty(l.used)}` : undefined}>
                    <Input inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} placeholder="0" />
                  </Field>
                  <Field label={tr("f_unit_cost")} required>
                    <Input inputMode="decimal" value={l.cost} onChange={(e) => setLine(l.key, { cost: e.target.value })} placeholder="0.00" />
                  </Field>
                  <div className="flex justify-end sm:pb-0.5">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-9 text-muted-foreground"
                      aria-label={tr("remove_board")}
                      disabled={lines.length === 1 || l.used > 0}
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-right text-sm text-muted-foreground">
              {tr("total")}: <span className="font-semibold tabular-nums text-foreground">{formatCents(total)}</span>
            </p>
          </FormSection>

          <Field label={tr("f_notes")}>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => void requestClose()}>
              {tr("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? tr("saving") : tr("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}
