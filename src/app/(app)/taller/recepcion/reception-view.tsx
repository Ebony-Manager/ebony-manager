"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { CircleCheck, FileText, Images, PackageCheck, Plus, RotateCcw, TriangleAlert, Truck, X } from "lucide-react";

import { strings, t } from "@/lib/i18n";
import { formatDateCompact } from "@/lib/planilla/format";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { BOARD_CARD_DONE, BoardColumn, BoardColumnEmpty, boardCardAccent } from "@/components/shared/board-column";
import { STATUS, TONE_COLOR, TONE_TEXT } from "@/lib/ui/status";
import { cn } from "@/lib/utils";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { FormSection } from "@/components/shared/form-section";
import { Field } from "@/components/shared/field";
import { StatusBadge } from "@/components/shared/status-badge";
import { DriveFileLink } from "@/components/shared/drive-file-link";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import type { IssueKind, ReceptionDelivery, ReceptionOrder, Retales } from "@/types/recepcion";
import { TallerTabs, type TallerTab } from "../taller-tabs";
import { DueLabel, OverdueBadge, daysUntil, useTt } from "../shared";
import { addIssueAction, receiveAction, reopenIssueAction, resolveIssueAction } from "./actions";
import { DeliveryStateBadge, IssueCard, PhotoPicker, PhotoStrip, useRt, type PickedPhoto, type Rt } from "./reception-shared";

/**
 * Taller → Producción: las órdenes pedidas en un tablero por etapa (por ahora Por recibir y Recibida · por armar;
 * vendrán armado, pintura e instalación). Cada tarjeta resume la orden; al tocarla se abre con sus entregas por
 * proveedor, donde Héctor (Recepción) coteja contra la hoja del proveedor y anota el resultado con fotos. Lo que falta o
 * llega dañado le llega a la diseñadora. Solo lo que hace falta: sin montos ni cotizaciones.
 */
export function ReceptionView({ orders, tabs, initialOpenId = null }: { orders: ReceptionOrder[]; tabs: TallerTab[]; initialOpenId?: string | null }) {
  const { lang, rt } = useRt();
  const pending = orders.filter((o) => o.status === "pedida");
  const received = orders.filter((o) => o.status === "recibida");
  const [tab, setTab] = React.useState<"pedida" | "recibida">(orders.find((o) => o.id === initialOpenId)?.status ?? "pedida");
  const [openId, setOpenId] = React.useState<string | null>(initialOpenId);
  const open = orders.find((o) => o.id === openId) ?? null;
  const stages = [
    { key: "pedida" as const, list: pending, icon: Truck, title: rt("tab_pending"), empty: rt("empty_pending") },
    { key: "recibida" as const, list: received, icon: PackageCheck, title: rt("tab_received"), empty: rt("empty_received") },
  ];
  const column = (st: (typeof stages)[number]) => (
    <BoardColumn key={st.key} icon={st.icon} color={TONE_COLOR[STATUS[`order_${st.key}`].tone]} title={st.title} count={st.list.length}>
      {st.list.length === 0 ? (
        <BoardColumnEmpty>{st.empty}</BoardColumnEmpty>
      ) : (
        st.list.map((o) => <OrderTile key={o.id} order={o} rt={rt} onOpen={() => setOpenId(o.id)} />)
      )}
    </BoardColumn>
  );
  return (
    <div className={PAGE_CLASS}>
      <TallerTabs current="produccion" tabs={tabs} placement="top" />
      <PageHeader title={tabs.length > 1 ? t(lang, strings.taller.title) : rt("title")} subtitle={rt("subtitle")} />
      <TallerTabs current="produccion" tabs={tabs} placement="page" />
      {/* Teléfono y tableta: una etapa a la vez (UI-RULES, tableros por etapa). */}
      <SegmentedFilter
        className="lg:hidden"
        value={tab}
        onChange={setTab}
        fill
        options={stages.map((st) => ({ value: st.key, label: `${st.title} (${st.list.length})`, icon: st.icon, iconClass: TONE_TEXT[STATUS[`order_${st.key}`].tone] }))}
      />
      <div className="lg:hidden">{column(stages.find((st) => st.key === tab)!)}</div>
      <div className="hidden gap-3 lg:grid lg:grid-cols-2">{stages.map(column)}</div>

      {/* La orden abierta: sus entregas por proveedor, para recibir y anotar problemas. */}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        {/* ui-allow: sin-campos (la ficha de la orden; cada acción abre su propio formulario). */}
        <DialogContent
          className="max-h-[92vh] max-w-[min(95vw,44rem)] overflow-y-auto"
          accent={open ? TONE_COLOR[STATUS[`order_${open.status}`].tone] : undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{open ? `${open.code} · ${open.projectName}` : ""}</DialogTitle>
          </DialogHeader>
          {open && <OrderCard order={open} rt={rt} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** La tarjeta de una orden en el tablero: código, proyecto, diseñadora, cuántos proveedores entregaron y lo pendiente. */
function OrderTile({ order, rt, onOpen }: { order: ReceptionOrder; rt: Rt; onOpen: () => void }) {
  const { tt } = useTt();
  const issues = order.deliveries.reduce((n, d) => n + d.issues.filter((i) => i.status !== "resuelta").length, 0);
  const delivered = order.deliveries.filter((d) => d.reception).length;
  const next = order.deliveries
    .filter((d) => !d.reception && d.deliveryDate)
    .map((d) => d.deliveryDate!)
    .sort()[0];
  const done = order.status === "recibida" && issues === 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("flex w-full flex-col gap-2 rounded-lg border border-l-[3px] border-border bg-card p-3 text-left transition-colors hover:bg-muted/40", done && BOARD_CARD_DONE)}
      style={boardCardAccent(TONE_COLOR[STATUS[`order_${order.status}`].tone])}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-foreground tabular-nums">{order.code}</span>
          <span className="block truncate text-xs text-muted-foreground">{order.projectName}</span>
        </span>
        {issues > 0 && <StatusBadge status="reception_con_problemas">{rt("open_issues", { n: issues })}</StatusBadge>}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {order.designerName && <span>{order.designerName}</span>}
        <span>{rt("delivered_n", { n: delivered, total: order.deliveries.length })}</span>
        {next && (daysUntil(next) < 0 ? <OverdueBadge dueDate={next} tt={tt} /> : <DueLabel dueDate={next} tt={tt} />)}
      </span>
    </button>
  );
}

function OrderCard({ order, rt }: { order: ReceptionOrder; rt: Rt }) {
  const open = order.deliveries.reduce((n, d) => n + d.issues.filter((i) => i.status !== "resuelta").length, 0);
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-foreground">
            {order.code} · {order.projectName}
          </p>
          {order.designerName && (
            <p className="text-sm text-muted-foreground">
              {rt("designer")}: {order.designerName}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {open > 0 && <StatusBadge status="reception_con_problemas">{rt("open_issues", { n: open })}</StatusBadge>}
          <StatusBadge status={`order_${order.status}`}>{rt(`order_status_${order.status}`)}</StatusBadge>
        </div>
      </div>

      <FormSection icon={Truck} title={rt("deliveries")} note={rt("deliveries_hint")}>
        {order.deliveries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{rt("no_deliveries")}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {order.deliveries.map((d) => (
              <DeliveryCard key={d.supplierRowId} delivery={d} rt={rt} />
            ))}
          </div>
        )}
      </FormSection>
      {/* Los documentos de la orden, discretos y al final (Carlos, 10 dic: lo importante es la entrega): una línea de
          enlaces para cotejar con lo que llegó. */}
      {order.docs.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
          <FileText className="size-3.5 shrink-0" />
          <span>{rt("docs")}:</span>
          {order.docs.map((d, i) => {
            // Si un documento tiene varios archivos (dos hojas de optimización), se numeran: «Optimización 1», «… 2».
            const same = order.docs.filter((x) => x.kind === d.kind);
            const n = same.length > 1 ? ` ${order.docs.slice(0, i + 1).filter((x) => x.kind === d.kind).length}` : "";
            return (
              <DriveFileLink key={d.id} id={d.id} name={d.name} mimeType={d.mimeType ?? undefined} title={d.name} className="font-medium whitespace-nowrap text-primary hover:underline">
                {rt(`doc_${d.kind}`)}
                {n}
              </DriveFileLink>
            );
          })}
        </p>
      )}
    </section>
  );
}

export function useSupplyLabel() {
  const { lang } = useRt();
  return React.useCallback(
    (d: Pick<ReceptionDelivery, "supplies" | "suppliesNote">) => (d.supplies === "otro" && d.suppliesNote ? d.suppliesNote : t(lang, strings.orden[`supply_${d.supplies}`])),
    [lang],
  );
}

/** Lo recibido de un proveedor, en una línea: completo o no, retales, fecha, notas y fotos. */
export function ReceptionSummary({ delivery, rt }: { delivery: ReceptionDelivery; rt: Rt }) {
  const { lang } = useRt();
  const r = delivery.reception;
  if (!r) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{r.receivedByName ? rt("received_by", { name: r.receivedByName, date: formatDateCompact(lang, r.receivedAt.slice(0, 10)) }) : rt("received_on", { date: formatDateCompact(lang, r.receivedAt.slice(0, 10)) })}</span>
        <span>{rt(r.complete ? "complete_yes" : "complete_no")}</span>
        <span>{rt(`retales_${r.retales}`)}</span>
      </p>
      {r.note && <p className="text-sm text-foreground">{r.note}</p>}
      <PhotoStrip photos={r.photos} />
    </div>
  );
}

function DeliveryCard({ delivery, rt }: { delivery: ReceptionDelivery; rt: Rt }) {
  const { lang } = useRt();
  const { tt } = useTt();
  const supply = useSupplyLabel();
  const [receiving, setReceiving] = React.useState(false);
  const [addingIssue, setAddingIssue] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);

  const resolve = async (id: string) => {
    setBusy(id);
    const res = await resolveIssueAction(id, null);
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success(rt("resolved_ok"));
  };
  const reopen = async (id: string) => {
    setBusy(id);
    const res = await reopenIssueAction(id);
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success(rt("reopened_ok"));
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-foreground">{delivery.supplierName}</p>
          <p className="text-sm text-muted-foreground">
            {supply(delivery)}
            {/* Ya recibida, o sin fecha: la fecha tal cual. Por recibir: la misma pieza que los trabajos de Taller
                («11-Dic-26 · en 3 días», «Se entrega hoy / mañana», «Atrasado · n días»; Carlos, 11 dic). */}
            {(delivery.reception || !delivery.deliveryDate) && (
              <>
                {" · "}
                {/* ui-allow: ya recibida o sin fecha: la fecha prometida tal cual, sin cuenta de días */}
                <span className="whitespace-nowrap">{delivery.deliveryDate ? rt("promised", { date: formatDateCompact(lang, delivery.deliveryDate) }) : rt("no_date")}</span>
              </>
            )}
          </p>
          {!delivery.reception && delivery.deliveryDate && (
            <div className="mt-1.5 flex text-xs text-muted-foreground">
              {daysUntil(delivery.deliveryDate) < 0 ? <OverdueBadge dueDate={delivery.deliveryDate} tt={tt} /> : <DueLabel dueDate={delivery.deliveryDate} tt={tt} />}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <DeliveryStateBadge delivery={delivery} rt={rt} />
          {/* Sin recibir: el botón va aquí, junto a su estado, sin gastar una fila aparte (Carlos, 10 dic). */}
          {!delivery.reception && (
            <Button size="sm" onClick={() => setReceiving(true)}>
              <PackageCheck className="size-4" />
              {rt("receive")}
            </Button>
          )}
        </div>
      </div>
      <ReceptionSummary delivery={delivery} rt={rt} />
      {delivery.issues.length > 0 && (
        <div className="flex flex-col gap-2">
          {delivery.issues.map((i) => (
            <IssueCard
              key={i.id}
              issue={i}
              rt={rt}
              actions={
                i.status === "resuelta" ? (
                  <Button size="sm" variant="ghost" disabled={busy === i.id} onClick={() => void reopen(i.id)}>
                    <RotateCcw className="size-4" />
                    {rt("reopen")}
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" disabled={busy === i.id} onClick={() => void resolve(i.id)}>
                    <CircleCheck className="size-4" />
                    {rt("resolve")}
                  </Button>
                )
              }
            />
          ))}
        </div>
      )}
      {delivery.reception && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => setAddingIssue(true)}>
            <TriangleAlert className="size-4" />
            {rt("add_issue")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setReceiving(true)}>
            <PackageCheck className="size-4" />
            {rt("edit_reception")}
          </Button>
        </div>
      )}
      {receiving && <ReceiveDialog delivery={delivery} rt={rt} onClose={() => setReceiving(false)} />}
      {addingIssue && <IssueDialog delivery={delivery} rt={rt} onClose={() => setAddingIssue(false)} />}
    </div>
  );
}

interface IssueDraft {
  key: number;
  kind: IssueKind;
  description: string;
  photos: PickedPhoto[];
}

const newIssue = (key: number): IssueDraft => ({ key, kind: "falta", description: "", photos: [] });

/** Los campos de un problema (falta / dañada, qué pieza, foto de la etiqueta). */
function IssueFields({
  supplierRowId,
  issue,
  onChange,
  errors,
  rt,
}: {
  supplierRowId: string;
  issue: IssueDraft;
  onChange: (next: IssueDraft) => void;
  errors: { description?: string; photos?: string };
  rt: Rt;
}) {
  return (
    <div className="flex flex-col gap-3">
      <Field label={rt("f_issue_kind")} required>
        <SegmentedFilter
          value={issue.kind}
          onChange={(kind) => onChange({ ...issue, kind })}
          fill
          wrap
          options={[
            { value: "falta", label: rt("kind_falta") },
            { value: "danada", label: rt("kind_danada") },
          ]}
        />
      </Field>
      <Field label={rt("f_issue_desc")} required error={errors.description}>
        <Input value={issue.description} placeholder={rt("issue_desc_ph")} onChange={(e) => onChange({ ...issue, description: e.target.value })} />
      </Field>
      <Field label={rt("f_issue_photos")} required={issue.kind === "danada"} error={errors.photos}>
        <PhotoPicker supplierRowId={supplierRowId} value={issue.photos} onChange={(photos) => onChange({ ...issue, photos })} addLabel={rt("add_label_photo")} invalid={!!errors.photos} rt={rt} />
      </Field>
    </div>
  );
}

const plainPhotos = (p: PickedPhoto[]) => p.map(({ id, name, mimeType }) => ({ id, name, mimeType }));

function ReceiveDialog({ delivery, rt, onClose }: { delivery: ReceptionDelivery; rt: Rt; onClose: () => void }) {
  const r = delivery.reception;
  const [complete, setComplete] = React.useState<"si" | "no">(r ? (r.complete ? "si" : "no") : "si");
  const [retales, setRetales] = React.useState<Retales>(r?.retales ?? "no");
  const [note, setNote] = React.useState(r?.note ?? "");
  const [photos, setPhotos] = React.useState<PickedPhoto[]>(r ? r.photos.map((p) => ({ ...p, preview: null })) : []);
  // Al corregir, los problemas ya anotados siguen en la entrega: aquí solo se agregan nuevos.
  const [issues, setIssues] = React.useState<IssueDraft[]>([]);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<string>();
  const dirty = React.useRef(false);
  const touch = () => (dirty.current = true);
  const { requestClose, dialog } = useDiscardGuard(() => dirty.current, onClose);
  const problems = complete === "no";
  const hasOpenBefore = delivery.issues.length > 0;

  const save = async () => {
    const active = problems ? issues : [];
    const ok = validate([
      ["photos", photos.length === 0, rt("err_photos")],
      ["issues", problems && active.length === 0 && !hasOpenBefore, rt("err_issues")],
      ...active.flatMap((i) => [
        [`desc_${i.key}`, !i.description.trim(), rt("err_desc")] as const,
        [`photo_${i.key}`, i.kind === "danada" && i.photos.length === 0, rt("err_label")] as const,
      ]),
    ]);
    if (!ok) return;
    setSaving(true);
    const res = await receiveAction(delivery.supplierRowId, {
      complete: !problems,
      retales,
      note: note.trim() || null,
      photos: plainPhotos(photos),
      issues: active.map((i) => ({ kind: i.kind, description: i.description, photos: plainPhotos(i.photos) })),
    });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(active.length ? rt("issue_saved") : rt("saved"));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-[min(95vw,36rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{rt("dialog_title", { supplier: delivery.supplierName })}</DialogTitle>
          <DialogDescription>{rt("dialog_hint")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <FormSection icon={PackageCheck} title={rt("sec_result")}>
            <Field label={rt("f_complete")} required>
              <SegmentedFilter
                value={complete}
                onChange={(v) => {
                  touch();
                  setComplete(v);
                  clear("issues");
                  // Con problemas, ya aparece el primero para llenar.
                  if (v === "no" && issues.length === 0 && !hasOpenBefore) setIssues([newIssue(1)]);
                }}
                fill
                wrap
                options={[
                  { value: "si", label: rt("opt_complete"), icon: CircleCheck },
                  { value: "no", label: rt("opt_problems"), icon: TriangleAlert },
                ]}
              />
            </Field>
            <Field label={rt("f_retales")} required>
              <SegmentedFilter
                value={retales}
                onChange={(v) => {
                  touch();
                  setRetales(v);
                }}
                fill
                options={[
                  { value: "si", label: rt("opt_si") },
                  { value: "no", label: rt("opt_no") },
                  { value: "na", label: rt("opt_na") },
                ]}
              />
            </Field>
            <Field label={rt("f_note")}>
              <Textarea
                rows={2}
                value={note}
                placeholder={rt("note_ph")}
                onChange={(e) => {
                  touch();
                  setNote(e.target.value);
                }}
              />
            </Field>
          </FormSection>

          <FormSection icon={Images} title={rt("sec_photos")} note={rt("photos_note")} error={error("photos")} required>
            <PhotoPicker
              supplierRowId={delivery.supplierRowId}
              value={photos}
              onChange={(p) => {
                touch();
                setPhotos(p);
                clear("photos");
              }}
              addLabel={rt("add_photos")}
              invalid={!!error("photos")}
              rt={rt}
            />
          </FormSection>

          {problems && (
            <FormSection
              icon={TriangleAlert}
              title={rt("sec_issues")}
              note={rt("issues_note")}
              error={error("issues")}
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    touch();
                    setIssues((l) => [...l, newIssue(Math.max(0, ...l.map((i) => i.key)) + 1)]);
                    clear("issues");
                  }}
                >
                  <Plus className="size-4" />
                  {rt("add_another")}
                </Button>
              }
            >
              {issues.map((i, n) => (
                <div key={i.key} className="flex flex-col gap-3 rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">{rt("issue_n", { n: n + 1 })}</span>
                    {(issues.length > 1 || hasOpenBefore) && (
                      // Como los demás bloques repetidos (Contacto 1 en Directorio): una X roja chica.
                      <button
                        type="button"
                        title={rt("remove_issue")}
                        aria-label={rt("remove_issue")}
                        onClick={() => setIssues((l) => l.filter((x) => x.key !== i.key))}
                        className="flex size-7 shrink-0 items-center justify-center rounded text-destructive hover:bg-destructive/10"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                  <IssueFields
                    supplierRowId={delivery.supplierRowId}
                    issue={i}
                    errors={{ description: error(`desc_${i.key}`), photos: error(`photo_${i.key}`) }}
                    onChange={(next) => {
                      touch();
                      setIssues((l) => l.map((x) => (x.key === i.key ? next : x)));
                      if (next.description.trim()) clear(`desc_${i.key}`);
                      if (next.photos.length) clear(`photo_${i.key}`);
                    }}
                    rt={rt}
                  />
                </div>
              ))}
            </FormSection>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => void requestClose()} disabled={saving}>
            {rt("cancel")}
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {rt(delivery.reception ? "edit_reception" : "receive")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

function IssueDialog({ delivery, rt, onClose }: { delivery: ReceptionDelivery; rt: Rt; onClose: () => void }) {
  const [issue, setIssue] = React.useState<IssueDraft>(newIssue(1));
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<"desc" | "photo">();
  const { requestClose, dialog } = useDiscardGuard(() => !!issue.description.trim() || issue.photos.length > 0, onClose);

  const save = async () => {
    const ok = validate([
      ["desc", !issue.description.trim(), rt("err_desc")],
      ["photo", issue.kind === "danada" && issue.photos.length === 0, rt("err_label")],
    ]);
    if (!ok) return;
    setSaving(true);
    const res = await addIssueAction(delivery.supplierRowId, { kind: issue.kind, description: issue.description, photos: plainPhotos(issue.photos) });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(rt("issue_saved"));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-[min(95vw,32rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{rt("issue_dialog_title", { supplier: delivery.supplierName })}</DialogTitle>
          <DialogDescription>{rt("issues_note")}</DialogDescription>
        </DialogHeader>
        <IssueFields
          supplierRowId={delivery.supplierRowId}
          issue={issue}
          errors={{ description: error("desc"), photos: error("photo") }}
          onChange={(next) => {
            setIssue(next);
            if (next.description.trim()) clear("desc");
            if (next.photos.length) clear("photo");
          }}
          rt={rt}
        />
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => void requestClose()} disabled={saving}>
            {rt("cancel")}
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {rt("add_issue")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

