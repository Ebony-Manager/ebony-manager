"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { CircleCheck, Layers, Plus, RotateCcw, Ruler, Trash2 } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { formatDateCompact } from "@/lib/planilla/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ADD_BUTTON_CLASS, AddLabel, EmptyState, PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { SearchInput } from "@/components/shared/search-input";
import { ListGroupHeader } from "@/components/shared/list-group-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { Field } from "@/components/shared/field";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ICON } from "@/lib/ui/concepts";
import { offcutSize, type Offcut, type OffcutStatus } from "@/types/retales";
import { addOffcutAction, closeOffcutAction, deleteOffcutAction, reopenOffcutAction } from "./actions";

type Ot = (k: keyof typeof strings.retales, vars?: Record<string, string | number>) => string;

function useOt() {
  const { lang } = useLang();
  const ot: Ot = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.retales[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, ot };
}

const num = (v: string) => Number(v.replace(",", "."));
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Almacén → Retales: lo que sobra del corte de los proveedores y se guarda para otro trabajo. Por material (o color),
 * cada retal con su medida, cuántos hay y de dónde salió (orden, proyecto, proveedor). Almacén lo usa (en qué proyecto)
 * o lo descarta; también anota uno a mano.
 */
export function OffcutsView({ offcuts, projects, canEdit }: { offcuts: Offcut[]; projects: { id: string; name: string }[]; canEdit: boolean }) {
  const { ot } = useOt();
  const [status, setStatus] = React.useState<OffcutStatus>("disponible");
  const [q, setQ] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [closing, setClosing] = React.useState<{ offcut: Offcut; status: "usado" | "descartado" } | null>(null);

  const count = (s: OffcutStatus) => offcuts.filter((o) => o.status === s).reduce((n, o) => n + o.qty, 0);
  const list = offcuts.filter((o) => o.status === status && (!q.trim() || fold(`${o.material} ${o.projectName ?? ""} ${o.orderCode ?? ""}`).includes(fold(q.trim()))));
  const groups = [...new Set(list.map((o) => o.material.trim()))].sort((a, b) => a.localeCompare(b, "es"));

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title={ot("title")}
        subtitle={ot("subtitle")}
        action={
          canEdit ? (
            <Button className={ADD_BUTTON_CLASS} onClick={() => setAdding(true)}>
              <Plus className="size-4" />
              <AddLabel>{ot("add")}</AddLabel>
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SegmentedFilter
          value={status}
          onChange={setStatus}
          fill
          options={(["disponible", "usado", "descartado"] as const).map((s) => ({ value: s, label: `${ot(`status_${s}`)} (${count(s)})` }))}
        />
        <SearchInput value={q} onChange={setQ} placeholder={ot("search")} className="sm:max-w-xs" />
      </div>

      {list.length === 0 ? (
        <EmptyState size="page" icon={Layers}>
          {ot(q.trim() ? "empty_search" : status === "disponible" ? "empty" : "empty_closed")}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => {
            const rows = list.filter((o) => o.material.trim() === g);
            return (
              <section key={g} className="flex flex-col gap-2">
                <ListGroupHeader title={g} count={rows.reduce((n, o) => n + o.qty, 0)} />
                <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                  {rows.map((o) => (
                    <OffcutRow key={o.id} offcut={o} canEdit={canEdit} ot={ot} onClose={(s) => setClosing({ offcut: o, status: s })} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {adding && <AddDialog ot={ot} suggestions={[...new Set(offcuts.map((o) => o.material.trim()))]} onClose={() => setAdding(false)} />}
      {closing && <CloseDialog {...closing} projects={projects} ot={ot} onClose={() => setClosing(null)} />}
    </div>
  );
}

function OffcutRow({ offcut: o, canEdit, ot, onClose }: { offcut: Offcut; canEdit: boolean; ot: Ot; onClose: (s: "usado" | "descartado") => void }) {
  const { lang } = useOt();
  const [busy, setBusy] = React.useState(false);
  const act = async (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) => {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(done);
  };
  const date = (d: string) => formatDateCompact(lang, d.slice(0, 10));
  return (
    <li className="flex flex-wrap items-start gap-3 p-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
        <Ruler className="size-4 text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground tabular-nums">
          {o.qty} × {offcutSize(o)}
        </p>
        <p className="text-xs text-muted-foreground">
          {o.orderCode ? ot("from_order", { code: o.orderCode, project: o.projectName ?? "—", supplier: o.supplierName ?? "—" }) : ot("manual")}
          {" · "}
          {ot("logged", { name: o.createdByName ?? "—", date: date(o.createdAt) })}
        </p>
        {o.notes && <p className="text-xs text-foreground">{o.notes}</p>}
        {o.status !== "disponible" && o.closedAt && (
          <p className="text-xs text-muted-foreground">
            {ot(o.status === "usado" ? "used_by" : "discarded_by", { name: o.closedByName ?? "—", date: date(o.closedAt) })}
            {o.usedProjectName ? ` · ${o.usedProjectName}` : ""}
            {o.closedNote ? ` · ${o.closedNote}` : ""}
          </p>
        )}
      </div>
      {canEdit && (
        // En el teléfono los botones van debajo, alineados con el texto, para no apretarlo (revisión 23 dic).
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 max-sm:w-full max-sm:justify-start max-sm:pl-12">
          {o.status === "disponible" ? (
            <>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onClose("usado")}>
                <CircleCheck className="size-4" />
                {ot("use")}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => onClose("descartado")}>
                {ot("discard")}
              </Button>
              {!o.orderCode && (
                <ConfirmButton iconOnly icon={Trash2} label={ot("delete")} confirmLabel={ot("delete_confirm")} disabled={busy} onConfirm={() => void act(() => deleteOffcutAction(o.id), ot("deleted"))} />
              )}
            </>
          ) : (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => reopenOffcutAction(o.id), ot("reopened"))}>
              <RotateCcw className="size-4" />
              {ot("reopen")}
            </Button>
          )}
        </div>
      )}
      {o.status !== "disponible" && <StatusBadge status={o.status === "usado" ? "offcut_usado" : "offcut_descartado"}>{ot(`status_${o.status}`)}</StatusBadge>}
    </li>
  );
}

function AddDialog({ ot, suggestions, onClose }: { ot: Ot; suggestions: string[]; onClose: () => void }) {
  const [f, setF] = React.useState({ material: "", length: "", width: "", thickness: "", qty: "1", notes: "" });
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"material" | "length" | "width" | "qty">();
  const { requestClose, dialog } = useDiscardGuard(() => !!(f.material || f.length || f.width || f.thickness || f.notes), onClose);
  const set = (k: keyof typeof f, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    if (k === "material" || k === "length" || k === "width" || k === "qty") clear(k);
  };
  const save = async () => {
    const ok = validate([
      ["material", !f.material.trim(), ot("err_material")],
      ["length", !(num(f.length) > 0), ot("err_size")],
      ["width", !(num(f.width) > 0), ot("err_size")],
      ["qty", !Number.isInteger(num(f.qty)) || num(f.qty) < 1, ot("err_qty")],
    ]);
    if (!ok) return;
    setSaving(true);
    const res = await addOffcutAction({
      material: f.material,
      lengthMm: num(f.length),
      widthMm: num(f.width),
      thicknessMm: num(f.thickness) > 0 ? num(f.thickness) : null,
      qty: num(f.qty),
      notes: f.notes.trim() || null,
    });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(ot("added"));
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-[min(95vw,30rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{ot("add_title")}</DialogTitle>
          <DialogDescription>{ot("add_hint")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label={ot("f_material")} required error={error("material")}>
            <Input list="offcut-materials" value={f.material} placeholder={ot("material_ph")} onChange={(e) => set("material", e.target.value)} />
          </Field>
          <datalist id="offcut-materials">
            {suggestions.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-4">
            <Field label={ot("f_length")} required error={error("length")}>
              <Input inputMode="decimal" value={f.length} onChange={(e) => set("length", e.target.value)} />
            </Field>
            <Field label={ot("f_width")} required error={error("width")}>
              <Input inputMode="decimal" value={f.width} onChange={(e) => set("width", e.target.value)} />
            </Field>
            <Field label={ot("f_thickness")}>
              <Input inputMode="decimal" value={f.thickness} onChange={(e) => set("thickness", e.target.value)} />
            </Field>
            <Field label={ot("f_qty")} required error={error("qty")}>
              <Input inputMode="numeric" value={f.qty} onChange={(e) => set("qty", e.target.value)} />
            </Field>
          </div>
          <Field label={ot("f_notes")}>
            <Textarea rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => void requestClose()} disabled={saving}>
            {ot("cancel")}
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {ot("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

function CloseDialog({
  offcut,
  status,
  projects,
  ot,
  onClose,
}: {
  offcut: Offcut;
  status: "usado" | "descartado";
  projects: { id: string; name: string }[];
  ot: Ot;
  onClose: () => void;
}) {
  const [qty, setQty] = React.useState(String(offcut.qty));
  const [projectId, setProjectId] = React.useState("none");
  const [note, setNote] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"qty">();
  const save = async () => {
    const ok = validate([["qty", !Number.isInteger(num(qty)) || num(qty) < 1 || num(qty) > offcut.qty, ot("err_qty_max", { max: offcut.qty })]]);
    if (!ok) return;
    setSaving(true);
    const res = await closeOffcutAction(offcut.id, status, num(qty), status === "usado" && projectId !== "none" ? projectId : null, note.trim() || null);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(ot(status === "usado" ? "used" : "discarded"));
    onClose();
  };
  return (
    // ui-allow: sin-campos (pocos datos, cada uno con su valor ya puesto: no hay nada que descartar).
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[min(95vw,28rem)]" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{ot(status === "usado" ? "use_title" : "discard_title")}</DialogTitle>
          <DialogDescription>
            {offcut.material} · {offcutSize(offcut)}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {offcut.qty > 1 && (
            <Field label={ot("f_how_many", { max: offcut.qty })} required error={error("qty")}>
              <Input
                inputMode="numeric"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                  clear("qty");
                }}
              />
            </Field>
          )}
          {status === "usado" && (
            <Field label={ot("f_project")} icon={ICON.project}>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{ot("no_project")}</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field label={ot("f_notes")}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            {ot("cancel")}
          </Button>
          <Button type="button" variant={status === "descartado" ? "destructive" : "default"} onClick={() => void save()} disabled={saving}>
            {ot(status === "usado" ? "use" : "discard")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
