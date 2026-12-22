"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { CheckCircle2, Download, FileText, History, Palette, Paperclip, Pencil, Play, RotateCcw, X } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STATUS, TONE_COLOR } from "@/lib/ui/status";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/page-header";
import { useShowMore } from "@/components/shared/show-more";
import { FormSection } from "@/components/shared/form-section";
import { StepPath, TINTED_HEADER_CLASS, tintedHeader } from "@/components/shared/step-path";
import { LoadingBlock } from "@/components/shared/loading-block";
import { formatDateCompact, formatDateTimeCompact } from "@/lib/planilla/format";
import { WORK_ORDER_FILE_MAX, type TallerPainter, type TallerPerson, type VeneerType, type WorkOrder, type WorkOrderEvent, type WorkOrderStatus } from "@/types/taller";
import { deleteWorkOrderAction, getWorkOrderEventsAction, removeWorkOrderFileAction, setWorkOrderStatusAction } from "./actions";
import { SampleSection, ShareSamplesButton, samplesDone } from "./sample-section";
import { DueLabel, OverdueBadge, PainterAvatar, daysUntil, PersonAvatar, WorkKindChip, WorkStatusBadge, formatSize, isOverdue, statusLabel, uploadWorkOrderFiles, useTt } from "./shared";

/**
 * La ficha de un trabajo: de qué es, quién lo hace y para cuándo, sus archivos para descargar, el botón grande del
 * paso siguiente (Empezar / Marcar listo / Reabrir) y el historial. Editar y borrar, para quien lo necesite.
 */
export function WorkOrderDetail({
  order,
  people,
  painters = [],
  veneers = [],
  onClose,
  onEdit,
  meUserId,
  isAdmin,
  canAct = true,
}: {
  order: WorkOrder | null;
  people: TallerPerson[];
  painters?: TallerPainter[];
  veneers?: VeneerType[];
  onClose: () => void;
  onEdit: (order: WorkOrder) => void;
  meUserId: string;
  isAdmin: boolean;
  /** Puede mover este trabajo (asignado, quien lo pidió o sin límite de categoría); si no, lo ve en modo lectura. */
  canAct?: boolean;
}) {
  const { lang, tt } = useTt();
  const [busy, setBusy] = React.useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [events, setEvents] = React.useState<WorkOrderEvent[] | null>(null);
  const { visible: eventsShown, more: eventsMore } = useShowMore(events ?? [], 3);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const orderId = order?.id ?? null;
  const updatedKey = order ? `${order.status}:${order.files.length}:${order.title}:${order.assigneeContractorId}` : "";

  // El historial se pide al abrir (y cuando el trabajo cambia), no con la lista.
  React.useEffect(() => {
    if (!orderId) return;
    let alive = true;
    getWorkOrderEventsAction(orderId).then((r) => {
      if (alive) setEvents(r.ok ? r.data : []);
    });
    return () => {
      alive = false;
    };
  }, [orderId, updatedKey]);

  if (!order) return null;
  const isSample = order.kind === "muestra";
  const person = people.find((p) => p.employeeId === order.assigneeId);
  const painter = painters.find((p) => p.contractorId === order.assigneeContractorId);
  const ownFiles = order.files.filter((f) => !f.sampleId);
  const canDelete = isAdmin || order.requestedBy === meUserId;
  const nameOfUser = (userId: string | null, actorName?: string | null) =>
    actorName ?? (userId ? people.find((p) => p.userId === userId)?.name : undefined) ?? tt("someone");
  const late = isOverdue(order);

  async function setStatus(status: WorkOrderStatus) {
    if (!order) return;
    // Al empezar una solicitud de muestras: recordatorio de pedir el material al proveedor (sin evidencia, solo la pregunta).
    if (order.kind === "muestra" && order.status === "por_hacer" && status === "en_proceso") {
      const ok = await confirm({
        title: tt("start_material_title"),
        message: tt("start_material_message"),
        confirmLabel: tt("start_material_yes"),
        cancelLabel: tt("start_material_no"),
      });
      if (!ok) return void toast(tt("start_material_later"), { icon: "🛒" });
    }
    setBusy(true);
    const res = await setWorkOrderStatusAction(order.id, status, order.projectId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tt("status_saved"));
  }

  async function remove() {
    if (!order) return;
    setBusy(true);
    const res = await deleteWorkOrderAction(order.id, order.projectId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tt("deleted"));
    onClose();
  }

  async function addFiles(list: File[]) {
    if (!order || list.length === 0) return;
    setBusy(true);
    const toastId = toast.loading(tt("uploading", { n: list.length }));
    const up = await uploadWorkOrderFiles(order.id, order.projectId, list);
    toast.dismiss(toastId);
    setBusy(false);
    for (const f of up.failed) toast.error(tt("upload_failed", { name: f.name, error: f.error }), { duration: 8000 });
    if (up.done > 0) toast.success(tt("uploaded"));
  }

  async function removeFile(fileId: string) {
    if (!order) return;
    setBusy(true);
    const res = await removeWorkOrderFileAction(fileId, order.projectId);
    setBusy(false);
    if (!res.ok) toast.error(res.error);
  }

  const when = (iso: string) => formatDateTimeCompact(lang, iso);
  const eventText = (e: WorkOrderEvent) => {
    switch (e.kind) {
      case "estado":
        return tt("ev_estado", { to: e.toStatus ? statusLabel(tt, e.toStatus) : "" });
      case "responsable":
        return e.detail ? tt("ev_responsable", { detail: e.detail }) : tt("ev_responsable_none");
      case "archivo_agregado":
        return tt("ev_archivo_agregado", { detail: e.detail ?? "" });
      case "archivo_borrado":
        return tt("ev_archivo_borrado", { detail: e.detail ?? "" });
      default:
        return tt(`ev_${e.kind}`);
    }
  };

  const WORK_PATH = ["por_hacer", "en_proceso", "listo"] as const;
  // El paso siguiente, en grande. Las muestras se marcan listas una por una (la solicitud queda lista sola), así
  // que para una solicitud de muestras solo está «Empezar».
  const next =
    isSample && order.status !== "por_hacer"
      ? null
      : order.status === "por_hacer"
      ? { label: tt("start"), icon: Play, to: "en_proceso" as const }
      : order.status === "en_proceso"
        ? { label: tt("finish"), icon: CheckCircle2, to: "listo" as const }
        : { label: tt("reopen"), icon: RotateCcw, to: "por_hacer" as const };

  return (
    // ui-allow: sin-campos (la ficha no tiene nada que escribir; editar abre su propio formulario con aviso)
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-h-[90vh] max-w-[min(95vw,36rem)] overflow-y-auto"
        accent={TONE_COLOR[STATUS[`work_${order.status}`].tone]}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {/* Encabezado como en Diseño: el color de su estado, qué es, el recorrido con el paso actual y quién lo lleva. */}
        <div className={TINTED_HEADER_CLASS} style={tintedHeader(TONE_COLOR[STATUS[`work_${order.status}`].tone])}>
          <DialogHeader className="gap-1">
            {/* Igual que la tarjeta: el proyecto es el título; en CNC, debajo, qué hay que hacer (las muestras van en su lista).
                El tipo va en la línea del título, a la derecha antes de la X; el recorrido, centrado debajo (Carlos, 15 dic). */}
            <div className="-mt-1 flex items-center justify-between gap-2 pr-7 sm:-mt-2">
              <DialogTitle>{order.projectName ?? tt("internal")}</DialogTitle>
              <span className="shrink-0">
                <WorkKindChip kind={order.kind} tt={tt} />
              </span>
            </div>
            {!isSample && <DialogDescription>{order.title}</DialogDescription>}
          </DialogHeader>
          {order.status === "cancelado" ? (
            <div className="flex justify-center">
              <WorkStatusBadge status={order.status} tt={tt} />
            </div>
          ) : (
            <StepPath
              current={WORK_PATH.indexOf(order.status)}
              steps={WORK_PATH.map((s) => ({ key: s, label: statusLabel(tt, s), icon: STATUS[`work_${s}`].icon, color: TONE_COLOR[STATUS[`work_${s}`].tone] }))}
            />
          )}
          {/* Los datos van dentro del encabezado: quién lo hace, para cuándo, quién lo pidió y cuándo. */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border/60 pt-3 text-sm">
            <Info
              label={isSample ? tt("f_painter") : tt("f_assignee")}
              value={
                <span className="flex items-center gap-1.5">
                  {isSample ? <PainterAvatar painter={painter} /> : <PersonAvatar person={person} />}
                  {isSample ? (painter?.name ?? tt("no_painter")) : (person?.name ?? tt("no_assignee"))}
                </span>
              }
            />
            <Info
              label={tt("f_due")}
              value={
                !order.dueDate ? (
                  "—"
                ) : order.status === "por_hacer" || order.status === "en_proceso" ? (
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                    {/* ui-allow: la ficha deja la fecha siempre a la vista junto a su cápsula (Carlos, 3 dic) */}
                    {formatDateCompact(lang, order.dueDate)}
                    {late ? (
                      <OverdueBadge dueDate={order.dueDate} tt={tt} />
                    ) : daysUntil(order.dueDate) <= 1 ? (
                      <DueLabel dueDate={order.dueDate} tt={tt} />
                    ) : (
                      <span className="text-muted-foreground">{`· ${tt("due_in_n", { n: daysUntil(order.dueDate) })}`}</span>
                    )}
                  </span>
                ) : (
                  // ui-allow: trabajo cerrado: la fecha tal cual
                  formatDateCompact(lang, order.dueDate)
                )
              }
            />
            <Info
              label={tt("requested_by")}
              value={
                <span className="flex items-center gap-1.5">
                  <PersonAvatar person={people.find((p) => !!order.requestedBy && p.userId === order.requestedBy)} />
                  {nameOfUser(order.requestedBy)}
                </span>
              }
            />
            {/* Cuándo se pidió (solo el día; la hora queda en el historial). */}
            <Info label={tt("requested_on")} value={formatDateCompact(lang, new Date(order.createdAt).toLocaleDateString("en-CA", { timeZone: "America/Panama" }))} />
            {order.doneAt && <Info label={tt("finished")} value={when(order.doneAt)} />}
          </dl>
        </div>

        {order.notes && <p className="whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm text-foreground">{order.notes}</p>}

        {canAct && next && order.status !== "cancelado" && (
          <Button size="lg" className="w-full" disabled={busy} onClick={() => void setStatus(next.to)} variant={order.status === "listo" ? "outline" : "default"}>
            <next.icon className="size-4" />
            {next.label}
          </Button>
        )}

        {isSample && (
          <FormSection
            icon={Palette}
            title={`${tt("samples")} · ${tt("samples_done", { done: samplesDone(order), n: order.samples.length })}`}
            action={<ShareSamplesButton order={order} veneers={veneers} tt={tt} lang={lang} />}
          >
            <SampleSection order={order} veneers={veneers} tt={tt} busy={busy} setBusy={setBusy} canRemove={canDelete} canAct={canAct} />
          </FormSection>
        )}

        {/* Archivos del trabajo: son del CNC. Las muestras llevan sus fotos en cada muestra (si una vieja trae archivos sueltos, se muestran). */}
        {(!isSample || ownFiles.length > 0) && (
          <FormSection
            icon={Paperclip}
            title={tt("files")}
            action={
              <>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    void addFiles(picked);
                  }}
                />
                <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={busy || !canAct} onClick={() => fileRef.current?.click()}>
                  {tt("add_files")}
                </Button>
              </>
            }
          >
            {ownFiles.length === 0 ? (
              <EmptyState>{tt("no_files")}</EmptyState>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {ownFiles.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatSize(f.sizeBytes)}</span>
                    {(f.sizeBytes ?? 0) <= WORK_ORDER_FILE_MAX && (
                      <Button asChild size="sm" variant="outline" className="h-7 shrink-0 px-2 text-xs">
                        <a href={`/api/drive/file/${f.driveFileId}?download=1`} download={f.name}>
                          <Download className="size-3.5" />
                          {tt("download")}
                        </a>
                      </Button>
                    )}
                    <ConfirmButton
                      iconOnly
                      icon={X}
                      label={tt("remove_file")}
                      confirmLabel={tt("confirm_remove")}
                      disabled={busy}
                      className="shrink-0 text-muted-foreground"
                      onConfirm={() => void removeFile(f.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </FormSection>
        )}

        <FormSection icon={History} title={tt("history")}>
          {events === null ? (
            <LoadingBlock rows={3} />
          ) : (
            <ul className="flex flex-col gap-1 text-xs">
              {eventsShown.map((e) => (
                <li key={e.id} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-foreground">
                    <span className="font-medium">{nameOfUser(e.actorId, e.actorName)}</span> · {eventText(e)}
                  </span>
                  <span className="shrink-0 text-muted-foreground">{when(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
          {eventsMore}
        </FormSection>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {/* Borrar es para siempre (historial, muestras, fotos): solo un admin o quien lo pidió. Los demás lo cancelan. */}
          {canDelete ? (
            <ConfirmButton className="text-muted-foreground" label={tt("delete")} confirmLabel={tt("confirm_delete")} disabled={busy} onConfirm={() => void remove()} />
          ) : (
            <span />
          )}
          <div className="flex flex-wrap gap-2">
            {order.status === "cancelado" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void setStatus("por_hacer")}>
                <RotateCcw className="size-3.5" />
                {tt("reopen")}
              </Button>
            )}
{canAct && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onEdit(order)}>
              <Pencil className="size-3.5" />
              {tt("edit")}
            </Button>
            )}
          </div>
        </div>
      </DialogContent>
      {confirmDialog}
    </Dialog>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      {/* Alto de la foto de la persona: las fechas quedan a la altura de los nombres de al lado. */}
      <dd className="flex min-h-7 items-center break-words text-foreground">{value}</dd>
    </div>
  );
}
