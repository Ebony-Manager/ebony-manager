"use client";

import { formatDateTimeCompact } from "@/lib/planilla/format";

import { TINTED_HEADER_CLASS, tintedHeader } from "@/components/shared/step-path";
import * as React from "react";
import toast from "react-hot-toast";
import Link from "next/link";
import { Factory, FileText, FolderOpen, History, Lock, PaintBucket, Pencil, RefreshCw, Undo2, X } from "lucide-react";

import { STATUS, TONE_COLOR } from "@/lib/ui/status";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { EmptyState } from "@/components/shared/page-header";
import { Field } from "@/components/shared/field";
import { useShowMore } from "@/components/shared/show-more";
import { FormSection } from "@/components/shared/form-section";
import { LoadingBlock } from "@/components/shared/loading-block";
import { useDiscardGuard, useFormBaseline } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ICON } from "@/lib/ui/concepts";
import type { DesignerOption, ItemEvent, ItemFile, ProjectItem } from "@/types/diseno";
import { ItemColors } from "./item-colors";
import { advanceItemAction, assignItemsAction, deleteItemAction, getItemEventsAction, removeItemFileAction, updateItemAction } from "./actions";
import { DesignerSelect, FEATURE_ICON, FILE_ICON, daysInStage, daysLabel, isLate, stageLabel, useTd } from "./shared";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/shared/status-badge";
import { STAGE_LATE_DAYS } from "@/types/diseno";
import { StagePanel } from "./stage-panel";
import { STAGE_STEP, fileAction } from "@/lib/diseno/steps";
import { blockKey } from "@/lib/diseno/blocks";
import { FileDropZone } from "@/components/shared/file-drop-zone";
import { DrivePicker } from "./drive-picker";
import { replaceItemFileAction } from "./actions";
import { uploadItemFiles } from "./shared";
import type { OrderSummary } from "@/types/produccion";
import { NewOrderDialog } from "./orden/shared";
import { orderPath } from "./orden/paths";
import { DriveFileLink } from "@/components/shared/drive-file-link";

/**
 * La ficha de un ítem: su etapa y desde cuándo, el paso siguiente en grande, sus archivos (hoja de medidas, fotos,
 * presentaciones por ronda) y el historial. Editar, «área no lista» (en Por medir) y borrar.
 */
export function ItemDialog({
  item,
  onClose,
  names,
  projectHref,
  projectName,
  designers = [],
  siblings = [],
  orders = [],
  onOpenOrder,
}: {
  /** Abrir una orden en su ventana flotante (desde el tablero o la ficha del proyecto). */
  onOpenOrder?: (orderId: string) => void;
  /** Las órdenes de producción del proyecto: un ítem aprobado muestra la suya o el botón para crearla. */
  orders?: OrderSummary[];
  item: ProjectItem | null;
  /** Los ítems del mismo proyecto: el documento de la etapa se puede subir para varios a la vez. */
  siblings?: ProjectItem[];
  onClose: () => void;
  names?: Record<string, string>;
  /** Las diseñadoras del proyecto: para asignar el ítem. */
  designers?: DesignerOption[];
  /** Desde el tablero: el enlace a la ficha del proyecto. */
  projectHref?: string;
  projectName?: string;
}) {
  const { lang, td } = useTd();
  const [busy, setBusy] = React.useState(false);
  const [events, setEvents] = React.useState<ItemEvent[] | null>(null);
  const { visible: eventsShown, more: eventsMore } = useShowMore(events ?? [], 3);
  const [editing, setEditing] = React.useState(false);
  const [ordering, setOrdering] = React.useState(false);
  const [replacing, setReplacing] = React.useState<ItemFile | null>(null);
  const itemId = item?.id ?? null;
  const key = item ? `${item.stage}:${item.files.length}:${item.name}:${item.designerId}:${item.notes}:${item.waitingClient}` : "";

  React.useEffect(() => {
    if (!itemId) return;
    let alive = true;
    getItemEventsAction(itemId).then((r) => {
      if (alive) setEvents(r.ok ? r.data : []);
    });
    return () => {
      alive = false;
    };
  }, [itemId, key]);

  if (!item) return null;
  const late = isLate(item);
  // Los del mismo proyecto en la misma etapa (este primero); marcados de entrada, los de su bloque (en Por medir, su área).
  const sameStage = [item, ...siblings.filter((s) => s.id !== item.id && s.projectId === item.projectId && s.stage === item.stage)];
  const projectOrders = orders.filter((o) => o.projectId === item.projectId);
  const myOrder = projectOrders.find((o) => o.itemIds.includes(item.id));
  const taken = new Set(projectOrders.flatMap((o) => o.itemIds));
  const freeApproved = sameStage.filter((s) => s.stage === "aprobado" && !taken.has(s.id));

  async function go(stepName: "volver") {
    if (!item) return;
    setBusy(true);
    const res = await advanceItemAction(item.id, stepName);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("moved"));
  }

  async function toggleWaiting(v: boolean) {
    if (!item) return;
    setBusy(true);
    const res = await updateItemAction(item.id, item.projectId, { waitingClient: v });
    setBusy(false);
    if (!res.ok) toast.error(res.error);
  }

  async function togglePaint(v: boolean) {
    if (!item) return;
    setBusy(true);
    const res = await updateItemAction(item.id, item.projectId, { needsPaint: v });
    setBusy(false);
    if (!res.ok) toast.error(res.error);
  }

  async function toggleNotReady(v: boolean, nextVisit: string | null) {
    if (!item) return;
    setBusy(true);
    const res = await updateItemAction(item.id, item.projectId, { areaNotReady: v, nextVisit });
    setBusy(false);
    if (!res.ok) toast.error(res.error);
  }

  async function assign(designerId: string | null) {
    if (!item) return;
    setBusy(true);
    const res = await assignItemsAction([item.id], item.projectId, designerId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("assigned"));
  }

  async function remove() {
    if (!item) return;
    setBusy(true);
    const res = await deleteItemAction(item.id, item.projectId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("deleted"));
    onClose();
  }

  async function removeFile(f: ItemFile) {
    if (!item) return;
    setBusy(true);
    const res = await removeItemFileAction(f.id, item.projectId);
    setBusy(false);
    if (!res.ok) toast.error(res.error);
  }

  const when = (iso: string) => formatDateTimeCompact(lang, iso);
  const fileLabel = (f: ItemFile) =>
    f.kind === "presentacion" ? td("file_presentacion", { n: f.round || 1 }) : f.kind === "medidas" ? td("file_medidas") : f.kind === "aprobada" ? td("file_aprobada") : td("file_foto");
  const eventText = (e: ItemEvent) =>
    e.kind === "etapa" && e.toStage ? td("ev_etapa", { to: stageLabel(td, e.toStage) }) : e.kind === "archivo" ? td("ev_archivo", { detail: e.detail ?? "" }) : e.kind === "editado" && e.detail ? e.detail : td(`ev_${e.kind}`);
  const who = (id: string | null) => (id && names?.[id]) || td("someone");

  return (
    // ui-allow: sin-campos (la ficha no tiene nada que escribir; editar y los pasos abren su propio formulario)
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      {/* Sin foco automático: si no, la diseñadora del encabezado (lo primero que se puede tocar) abre marcada. */}
      <DialogContent
        className="max-h-[90vh] max-w-[min(95vw,34rem)] overflow-y-auto"
        accent={TONE_COLOR[STATUS[`item_${item.stage}`].tone]}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {/* Encabezado con un tono suave del color de la etapa: el ítem, su proyecto y cómo va. */}
        <div
          className={TINTED_HEADER_CLASS}
          style={tintedHeader(TONE_COLOR[STATUS[`item_${item.stage}`].tone])}
        >
          <DialogHeader className="gap-1">
            <DialogTitle className="pr-6">{item.name}</DialogTitle>
            {/* Dónde está: el proyecto (enlace) y, debajo, área y tipo, cada uno con su ícono. */}
            <div className="flex flex-col gap-0.5 text-sm text-muted-foreground">
              {(projectHref || projectName) && (
                <span className="flex min-w-0 items-center gap-1.5">
                  <ICON.project className="size-3.5 shrink-0" />
                  {projectHref ? (
                    <Link href={projectHref} className="truncate font-medium text-foreground hover:underline">
                      {projectName ?? td("open_project")}
                    </Link>
                  ) : (
                    <span className="truncate font-medium text-foreground">{projectName}</span>
                  )}
                </span>
              )}
              <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="flex items-center gap-1.5">
                  <ICON.location className="size-3.5 shrink-0" />
                  {item.area || td("no_area")}
                </span>
                {item.kind && (
                  <span className="flex items-center gap-1.5">
                    <ICON.category className="size-3.5 shrink-0" />
                    {item.kind}
                  </span>
                )}
              </span>
            </div>
          </DialogHeader>
          {/* Cómo va (la etapa con sus días, en una sola pieza) y, a la derecha, quién lo lleva. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
            {/* La etapa y, en una frase, desde cuándo está ahí; si pasó el plazo, lo dice en rojo con el plazo. */}
            {/* Dos cápsulas: la etapa con cuánto lleva en ella y, si pasó el plazo, cuántos días va atrasado. */}
            <StatusBadge status={`item_${item.stage}`}>
              {stageLabel(td, item.stage)} · {daysInStage(item) === 0 ? td("in_stage_today") : td("in_stage_since", { days: daysLabel(td, daysInStage(item)) })}
            </StatusBadge>
            {late && <StatusBadge status="work_atrasado">{td("late_by", { days: daysLabel(td, daysInStage(item) - STAGE_LATE_DAYS) })}</StatusBadge>}
            {item.round > 0 && <span className="text-muted-foreground">{td("round", { n: item.round })}</span>}
            {item.areaNotReady && <span className="text-muted-foreground">{td("area_not_ready")}</span>}
            {item.waitingClient && <span className="text-muted-foreground">{td("waiting_client")}</span>}
            {designers.length > 0 && (
              <span className="ml-auto">
                <DesignerSelect compact value={item.designerId} options={designers} placeholder={td("unassigned")} disabled={busy} onChange={(v) => void assign(v)} />
              </span>
            )}
          </div>
        </div>

        {/* Primero qué es (lo que se cotizó); después lo que lleva. */}
        <FormSection icon={ICON.notes} title={td("notes_title")}>
          {item.notes ? <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">{item.notes}</p> : <p className="text-sm text-muted-foreground">{td("no_notes")}</p>}
        </FormSection>

        {/* Lo que lleva, en cajitas: Pintura se toca para corregirla (la orden solo pide color de estos); lo demás sale solo
            de la receta y la descripción. */}
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">{td("feat_title")}</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={item.needsPaint}
              disabled={busy}
              onClick={() => void togglePaint(!item.needsPaint)}
              title={item.fromQuote ? td("needs_paint_hint_quote") : td("needs_paint_hint")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                item.needsPaint ? "border-primary/40 bg-primary/10 text-foreground" : "border-dashed border-border text-muted-foreground line-through hover:bg-muted/40",
              )}
            >
              <PaintBucket className="size-3.5" />
              {td("feat_paint")}
            </button>
            {/* Su color al lado: el cuadrito, o «Falta el color» en naranja. */}
            {item.needsPaint && <ItemColors compact projectId={item.projectId} itemId={item.id} itemName={item.name} colors={item.colors} disabled={busy} />}
            {item.features.map((f) => {
              const Icon = FEATURE_ICON[f];
              return (
                <span key={f} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground">
                  <Icon className="size-3.5 text-muted-foreground" />
                  {td(`feat_${f}`)}
                </span>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">{td("feat_paint_toggle")}</p>
        </div>

        {item.stage === "aprobado" && (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
            {myOrder ? (
              onOpenOrder ? (
                <Button className="w-full" onClick={() => onOpenOrder(myOrder.id)}>
                  <Factory className="size-4" />
                  {td("open_order", { n: myOrder.code })}
                </Button>
              ) : (
                <Button asChild className="w-full">
                  <Link href={orderPath(myOrder.id)}>
                    <Factory className="size-4" />
                    {td("open_order", { n: myOrder.code })}
                  </Link>
                </Button>
              )
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{td("approved_next")}</p>
                <Button className="w-full" onClick={() => setOrdering(true)}>
                  <Factory className="size-4" />
                  {td("create_order")}
                </Button>
              </>
            )}
          </div>
        )}

        {/* El ida y vuelta con el cliente va por WhatsApp: esta casilla solo dice que la pelota está con el cliente. */}
        {item.stage === "en_diseno" && (
          <label className="-mt-1 flex cursor-pointer items-center gap-2 text-sm select-none" title={td("waiting_client_hint")}>
            <input type="checkbox" className="size-4 accent-primary" checked={item.waitingClient} disabled={busy} onChange={(e) => void toggleWaiting(e.target.checked)} />
            {td("waiting_client")}
            <span className="text-xs text-muted-foreground">· {td("waiting_client_hint")}</span>
          </label>
        )}

        {item.stage === "por_medir" && (
          <div className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm select-none">
              <input type="checkbox" className="size-4 accent-primary" checked={item.areaNotReady} disabled={busy} onChange={(e) => void toggleNotReady(e.target.checked, item.nextVisit)} />
              {td("area_not_ready")}
            </label>
            {item.areaNotReady && (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                {td("next_visit")}
                <Input type="date" className="h-8 w-auto" aria-label={td("next_visit")} defaultValue={item.nextVisit ?? ""} onBlur={(e) => e.target.value !== (item.nextVisit ?? "") && void toggleNotReady(true, e.target.value || null)} />
              </span>
            )}
          </div>
        )}

        {/* Archivos: arriba, el documento que pide la etapa (se sube aquí, para este y otros ítems) y el paso; abajo, lo cargado. */}
        <FormSection icon={FileText} title={td("files_title")}>
          {STAGE_STEP[item.stage] && (
            <StagePanel
              key={`${item.id}:${item.stage}`}
              items={sameStage}
              defaultChecked={sameStage.filter((s) => blockKey(s) === blockKey(item)).map((s) => s.id)}
            />
          )}
          {item.files.length === 0 ? (
            !STAGE_STEP[item.stage] && <EmptyState>{td("no_files")}</EmptyState>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {item.files.map((f) => (
                <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  {(() => {
                    // Cada documento con su ícono y color: medidas (regla), presentación, aprobada (sello verde), foto.
                    const { icon: KindIcon, className } = FILE_ICON[f.kind];
                    return <KindIcon className={`size-4 shrink-0 ${className}`} />;
                  })()}
                  <DriveFileLink id={f.driveFileId} name={f.name} className="min-w-0 flex-1 truncate hover:underline">
                    <span className="text-xs text-muted-foreground">{fileLabel(f)} · </span>
                    {f.name}
                  </DriveFileLink>
                  {(() => {
                    // La hoja de medidas o la aprobada de un paso ya dado solo se cambia; en una orden en revisión, nada.
                    const action = fileAction(item, f, myOrder?.status ?? null);
                    if (action === "fijo") return <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label={td("file_locked")} />;
                    if (action === "cambiar")
                      return (
                        <Button type="button" size="sm" variant="ghost" className="h-7 shrink-0 px-2 text-xs" disabled={busy} onClick={() => setReplacing(f)}>
                          <RefreshCw className="size-3.5" />
                          {td("replace_file")}
                        </Button>
                      );
                    return (
                      <ConfirmButton iconOnly icon={X} label={td("remove_file")} confirmLabel={td("confirm_remove")} disabled={busy} className="shrink-0 text-muted-foreground" onConfirm={() => void removeFile(f)} />
                    );
                  })()}
                </li>
              ))}
            </ul>
          )}
        </FormSection>

        <FormSection icon={History} title={td("history")}>
          {events === null ? (
            <LoadingBlock rows={3} />
          ) : (
            <ul className="flex flex-col gap-1 text-xs">
              {eventsShown.map((e) => (
                <li key={e.id} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-foreground">
                    <span className="font-medium">{e.actorName || who(e.actorId)}</span> · {eventText(e)}
                  </span>
                  <span className="shrink-0 text-muted-foreground">{when(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
          {eventsMore}
        </FormSection>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <ConfirmButton className="text-muted-foreground" label={td("delete")} confirmLabel={td("confirm_delete")} disabled={busy} onConfirm={() => void remove()} />
          <div className="flex flex-wrap gap-2">
            {item.stage !== "por_medir" && item.stage !== "en_produccion" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void go("volver")}>
                <Undo2 className="size-3.5" />
                {td("step_volver")}
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" />
              {td("edit")}
            </Button>
          </div>
        </div>
      </DialogContent>
      <EditItemDialog item={editing ? item : null} onClose={() => setEditing(false)} />
      <ReplaceFileDialog item={item} file={replacing} label={replacing ? fileLabel(replacing) : ""} onClose={() => setReplacing(null)} />
      <NewOrderDialog open={ordering} projectId={item.projectId} freeItems={freeApproved} onClose={() => setOrdering(false)} onCreated={onOpenOrder} />
    </Dialog>
  );
}

/** Cambiar área, nombre o tipo del ítem. */
function EditItemDialog({ item, onClose }: { item: ProjectItem | null; onClose: () => void }) {
  const { td } = useTd();
  const [area, setArea] = React.useState("");
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"name">();
  const { isDirty, markSeeded } = useFormBaseline(() => JSON.stringify([area, name, kind, notes]));
  const open = !!item;

  /* eslint-disable react-hooks/set-state-in-effect -- siembra al abrir. */
  React.useEffect(() => {
    if (!item) return;
    reset();
    setArea(item.area);
    setName(item.name);
    setKind(item.kind);
    setNotes(item.notes ?? "");
    markSeeded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, open]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const { requestClose, dialog } = useDiscardGuard(isDirty, onClose);
  if (!item) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item || !validate([["name", !name.trim(), td("err_name")]])) return;
    setSaving(true);
    const res = await updateItemAction(item.id, item.projectId, { area, name, kind, notes });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("saved"));
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && void requestClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{td("edit_title")}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <Field label={td("f_area")}>
            <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder={td("f_area_ph")} />
          </Field>
          <Field label={td("f_name")} required error={error("name")}>
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clear("name");
              }}
              placeholder={td("f_name_ph")}
            />
          </Field>
          <Field label={td("f_kind")}>
            <Input value={kind} onChange={(e) => setKind(e.target.value)} placeholder={td("f_kind_ph")} />
          </Field>
          <Field label={td("f_notes")}>
            <Textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={td("f_notes_ph")} />
          </Field>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => void requestClose()}>
              {td("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? td("saving") : td("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

/** Cambiar un documento por otra versión: se arrastra o se escoge de Drive; la anterior sale al entrar la nueva. */
function ReplaceFileDialog({ item, file, label, onClose }: { item: ProjectItem; file: ItemFile | null; label: string; onClose: () => void }) {
  const { td } = useTd();
  const [busy, setBusy] = React.useState(false);
  const [picking, setPicking] = React.useState(false);
  if (!file) return null;

  async function replace(next: Parameters<typeof replaceItemFileAction>[1]) {
    if (!file) return;
    setBusy(true);
    const res = await replaceItemFileAction(file.id, next);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("doc_uploaded"));
    onClose();
  }

  async function upload(f: File) {
    if (!file) return;
    setBusy(true);
    const up = await uploadItemFiles(item.projectId, [{ file: f, kind: file.kind }]);
    setBusy(false);
    for (const x of up.failed) toast.error(td("upload_failed", { name: x.name, error: x.error }), { duration: 8000 });
    if (up.uploaded[0]) await replace({ upload: up.uploaded[0] });
  }

  return (
    // ui-allow: sin-campos (se arrastra o se escoge un archivo; no hay nada que escribir)
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {td("replace_file")} · {label}
          </DialogTitle>
        </DialogHeader>
        <p className="truncate text-sm text-muted-foreground">{file.name}</p>
        <FileDropZone accept="application/pdf,image/*" label={td("drop_replace")} busy={busy} busyLabel={td("uploading")} onFiles={(fs) => void upload(fs[0])} />
        <Button type="button" variant="outline" disabled={busy} onClick={() => setPicking(true)}>
          <FolderOpen className="size-4" />
          {td("pick_drive")}
        </Button>
        <DrivePicker projectId={item.projectId} open={picking} onPick={(f) => (setPicking(false), void replace({ driveFileId: f.id }))} onClose={() => setPicking(false)} />
      </DialogContent>
    </Dialog>
  );
}
