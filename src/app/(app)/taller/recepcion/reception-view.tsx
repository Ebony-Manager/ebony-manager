"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ChevronDown, CircleCheck, Clock, FileText, Images, PackageCheck, Plus, RotateCcw, TriangleAlert, Truck, Ruler } from "lucide-react";

import { strings, t } from "@/lib/i18n";
import { formatDateCompact } from "@/lib/planilla/format";
import { Button } from "@/components/ui/button";
import { RemoveButton } from "@/components/shared/remove-button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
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
import type { IssueKind, ReceptionDelivery, Retales } from "@/types/recepcion";
import type { BoardOrder, SupervisorOptions } from "@/types/taller-produccion";
import { PRODUCTION_STATUSES, type ProductionStatus } from "@/lib/produccion/flow";
import { offcutSize } from "@/types/retales";
import { TallerTabs, type TallerTab } from "../taller-tabs";
import { DueDate } from "@/components/shared/due-date";
import { addIssueAction, receiveAction, reopenIssueAction, resolveIssueAction } from "./actions";
import { ItemsLine, ItemsList } from "../produccion/item-marks";
import { Fact, PeopleLine, ShopFacts, ShopSteps, ShopTileLine, designerOf, orderPeople, useShopFlow } from "../produccion/shop-section";
import { TINTED_HEADER_CLASS, tintedHeader } from "@/components/shared/step-path";
import { daysInStage, daysLabel, useTd } from "@/app/(app)/diseno/shared";
import { DeliveryStateBadge, IssueCard, PhotoPicker, PhotoStrip, useRt, type PickedPhoto, type Rt } from "./reception-shared";

/**
 * Taller → Producción: las órdenes en un tablero por etapa, de Por recibir a Instalada. Cada tarjeta resume la orden con
 * lo que lleva cada ítem; al tocarla se abre con su recorrido, sus autorizaciones y sus entregas por proveedor, donde
 * Héctor (Recepción) coteja contra la hoja del proveedor y anota el resultado con fotos. De Recibida en adelante la mueve
 * quien supervisa producción (`supervisor`; null = solo mira y recibe). Sin montos ni cotizaciones.
 */
export function ReceptionView({ orders, tabs, supervisor, initialOpenId = null }: { orders: BoardOrder[]; tabs: TallerTab[]; supervisor: SupervisorOptions | null; initialOpenId?: string | null }) {
  const { lang, rt } = useRt();
  const [tab, setTab] = React.useState<ProductionStatus>(orders.find((o) => o.id === initialOpenId)?.status ?? "pedida");
  const [openId, setOpenId] = React.useState<string | null>(initialOpenId);
  const open = orders.find((o) => o.id === openId) ?? null;
  const stages = PRODUCTION_STATUSES.map((key) => ({
    key,
    list: orders.filter((o) => o.status === key),
    icon: STATUS[`order_${key}`].icon,
    title: rt(key === "pedida" ? "tab_pending" : key === "recibida" ? "tab_received" : `tab_${key}`),
    empty: rt(key === "pedida" ? "empty_pending" : "empty_stage"),
  }));
  const tiles = (st: (typeof stages)[number]) =>
    st.list.map((o) => <OrderTile key={o.id} order={o} rt={rt} onOpen={() => setOpenId(o.id)} />);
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
      {/* Como Trabajos, Diseño y Ventas: en el teléfono, debajo del selector van las tarjetas sin la cabecera de la columna
          (ya la dice el selector). */}
      <div className="flex flex-col gap-2 lg:hidden">
        {(() => {
          const st = stages.find((x) => x.key === tab)!;
          return st.list.length === 0 ? <EmptyState>{st.empty}</EmptyState> : tiles(st);
        })()}
      </div>
      {/* Son 7 etapas: cada columna guarda su ancho y el tablero se desliza de lado. */}
      <div className="hidden auto-cols-[minmax(15.5rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2 lg:grid">{stages.map(column)}</div>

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
          {open && <OrderCard order={open} supervisor={supervisor} onMoved={setTab} rt={rt} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** La tarjeta de una orden en el tablero: código, proyecto, ítems por área, con lo que lleva cada uno, y según la etapa sus proveedores o quién la tiene en el taller. */
function OrderTile({ order, rt, onOpen }: { order: BoardOrder; rt: Rt; onOpen: () => void }) {
  const issues = order.deliveries.reduce((n, d) => n + d.issues.filter((i) => i.status !== "resuelta").length, 0);
  const next = order.deliveries
    .filter((d) => !d.reception && d.deliveryDate)
    .map((d) => d.deliveryDate!)
    .sort()[0];
  const done = order.status === "instalada";
  const receiving = order.status === "pedida" || order.status === "recibida";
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
      {order.items.length > 0 && <ItemsLine items={order.items} max={4} />}
      {!receiving && <ShopTileLine order={order} />}
      {/* Los proveedores a simple vista: llega «Móvil» y se sabe cuál orden es sin abrirlas todas. */}
      {receiving && (
        <span className="flex flex-wrap gap-1">
          {/* Ya entregó: cápsula verde de «recibido» (algo que pasó, no tachado como si fuera un problema, Carlos 18 dic);
              falta: la cápsula «por recibir». */}
          {order.deliveries.map((d) => (
            <StatusBadge key={d.supplierRowId} status={d.reception ? "reception_recibida" : "reception_por_recibir"}>
              {d.supplierName}
            </StatusBadge>
          ))}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {/* Quién la tiene, con su cara (como el pie de las órdenes en Diseño). */}
        <PeopleLine people={orderPeople(order)} className="max-w-full" />
        {/* La próxima entrega: la pieza común de fecha límite (una entrega: «Atrasada»). */}
        {next && <DueDate dueDate={next} gender="f" />}
        {/* Desde que se recibe: cuánto lleva en su etapa, como las órdenes de Diseño (Carlos, 22 dic). */}
        {order.status !== "pedida" && !done && <StageAge since={order.statusSince} />}
      </span>
    </button>
  );
}

/** Cuánto lleva la orden en su etapa: «hace 3 días» / «hoy» (las mismas palabras que el tablero de Diseño). */
function StageAge({ since, className }: { since: string; className?: string }) {
  const { td } = useTd();
  const n = daysInStage({ stageSince: since });
  return (
    <span className={cn("flex shrink-0 items-center gap-1 text-xs text-muted-foreground", className)}>
      <Clock className="size-3.5" />
      {n === 0 ? td("in_stage_today") : td("in_stage_since", { days: daysLabel(td, n) })}
    </span>
  );
}

function OrderCard({ order, supervisor, onMoved, rt }: { order: BoardOrder; supervisor: SupervisorOptions | null; onMoved: (status: ProductionStatus) => void; rt: Rt }) {
  const open = order.deliveries.reduce((n, d) => n + d.issues.filter((i) => i.status !== "resuelta").length, 0);
  const shop = useShopFlow(order, supervisor, onMoved);
  const designer = designerOf(order);
  return (
    // Va dentro de la ventana: sin borde propio (no tarjeta sobre tarjeta) y con aire a la derecha para la X.
    <section className="flex flex-col gap-4">
      {/* Encabezado como la ficha de un trabajo de Taller (Carlos, 31 dic): el color de su etapa, qué orden es, el
          recorrido a la izquierda bajo el título y, abajo, cada dato con su nombre: quién la diseñó, desde cuándo está en
          la etapa y lo del taller que ya hay (quién arma, pinta o embala, la entrega final). Igual en todas las etapas. */}
      <div className={TINTED_HEADER_CLASS} style={tintedHeader(TONE_COLOR[STATUS[`order_${order.status}`].tone])}>
        <p className="min-w-0 pr-8 text-base font-semibold text-foreground">
          {order.code} · {order.projectName}
        </p>
        {order.status === "pedida" ? (
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge status="order_pedida">{rt("order_status_pedida")}</StatusBadge>
            {open > 0 && <StatusBadge status="reception_con_problemas">{rt("open_issues", { n: open })}</StatusBadge>}
          </div>
        ) : (
          <ShopSteps status={order.status} hasPaint={order.items.some((i) => i.needsPaint)} className="justify-start" />
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border/60 pt-3 text-sm">
          {designer && (
            <Fact label={rt("designer")}>
              <PeopleLine people={[designer]} />
            </Fact>
          )}
          {order.status !== "pedida" && (
            <Fact label={rt("in_stage_l")}>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <StageAge since={order.statusSince} className="text-sm text-foreground" />
                {open > 0 && <StatusBadge status="reception_con_problemas">{rt("open_issues", { n: open })}</StatusBadge>}
              </span>
            </Fact>
          )}
          {order.status !== "pedida" && <ShopFacts order={order} onChangeAssemblers={shop.changeAssemblers} />}
        </dl>
      </div>

      {order.items.length > 0 && <ItemsList items={order.items} />}

      {order.status !== "pedida" && shop.history}

      {/* Por recibir: las entregas son lo principal. Ya recibida, quedan como historial plegado (Carlos, 22 dic), salvo
          que tenga un problema abierto, que se ve. */}
      {order.status === "pedida" || open > 0 ? (
        <FormSection icon={Truck} title={rt("deliveries")} note={rt("deliveries_hint")}>
          {order.deliveries.length === 0 ? (
            <p className="text-sm text-muted-foreground">{rt("no_deliveries")}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {order.deliveries.map((d) => (
                <DeliveryCard key={d.supplierRowId} delivery={d} materials={order.materials} rt={rt} />
              ))}
            </div>
          )}
        </FormSection>
      ) : (
        order.deliveries.length > 0 && (
          <details className="group border-t border-border pt-3">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
              <Truck className="size-4 text-primary" />
              {rt("deliveries")} ({order.deliveries.length})
              <span className="text-xs font-normal text-muted-foreground">· {order.deliveries.map((d) => d.supplierName).join(", ")}</span>
              <ChevronDown className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              {order.deliveries.map((d) => (
                <DeliveryCard key={d.supplierRowId} delivery={d} materials={order.materials} rt={rt} />
              ))}
            </div>
          </details>
        )
      )}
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
      {order.status !== "pedida" && shop.footer}
      {shop.dialogs}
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
      {/* Un retal por línea (no un párrafo corrido): cantidad, material y medida. */}
      {delivery.offcuts.length > 0 && (
        <div className="flex flex-col gap-1 text-xs">
          <p className="font-medium text-muted-foreground">
            {rt("sec_offcuts")} ({delivery.offcuts.length})
          </p>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {delivery.offcuts.map((o, i) => (
              <li key={i} className="flex items-baseline gap-2 px-2.5 py-1.5">
                <span className="w-7 shrink-0 tabular-nums text-muted-foreground">{o.qty} ×</span>
                <span className="min-w-0 flex-1 text-foreground">{o.material}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{offcutSize(o)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <PhotoStrip photos={r.photos} />
    </div>
  );
}

function DeliveryCard({ delivery, materials, rt }: { delivery: ReceptionDelivery; materials: string[]; rt: Rt }) {
  const { lang } = useRt();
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
                {supply(delivery) ? " · " : ""}
                {/* ui-allow: ya recibida o sin fecha: la fecha prometida tal cual, sin cuenta de días */}
                <span className="whitespace-nowrap">{delivery.deliveryDate ? rt("promised", { date: formatDateCompact(lang, delivery.deliveryDate) }) : rt("no_date")}</span>
              </>
            )}
          </p>
          {!delivery.reception && delivery.deliveryDate && (
            <div className="mt-1.5 flex text-xs text-muted-foreground">
              <DueDate dueDate={delivery.deliveryDate} gender="f" />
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
      {receiving && <ReceiveDialog delivery={delivery} materials={materials} rt={rt} onClose={() => setReceiving(false)} />}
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

interface OffcutDraft {
  key: number;
  material: string;
  thickness: string;
  length: string;
  width: string;
  qty: string;
}
const newOffcut = (key: number): OffcutDraft => ({ key, material: "", thickness: "", length: "", width: "", qty: "1" });
const num = (v: string) => Number(v.replace(",", "."));

/** Un retal: material o color (con sugerencias de los colores de la orden), espesor, largo × ancho en mm y cuántos. */
function OffcutFields({
  draft,
  listId,
  error,
  rt,
  onChange,
  onRemove,
  n,
}: {
  n: number;
  draft: OffcutDraft;
  listId: string;
  error: (k: string) => string | undefined;
  rt: Rt;
  onChange: (next: OffcutDraft) => void;
  onRemove?: () => void;
}) {
  const k = draft.key;
  const set = (patch: Partial<OffcutDraft>) => onChange({ ...draft, ...patch });
  return (
    // Igual que cada problema: «Retal n» arriba con su X roja a la derecha (Carlos, 16 dic).
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{rt("offcut_n", { n })}</span>
        {onRemove && <RemoveButton label={rt("remove_offcut")} onClick={onRemove} />}
      </div>
      <Field label={rt("f_offcut_material")} required error={error(`om_${k}`)}>
        <Input list={listId} value={draft.material} placeholder={rt("offcut_material_ph")} onChange={(e) => set({ material: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-4">
        <Field label={rt("f_offcut_length")} required error={error(`ol_${k}`)}>
          <Input inputMode="decimal" value={draft.length} onChange={(e) => set({ length: e.target.value })} />
        </Field>
        <Field label={rt("f_offcut_width")} required error={error(`ow_${k}`)}>
          <Input inputMode="decimal" value={draft.width} onChange={(e) => set({ width: e.target.value })} />
        </Field>
        <Field label={rt("f_offcut_thickness")}>
          <Input inputMode="decimal" value={draft.thickness} onChange={(e) => set({ thickness: e.target.value })} />
        </Field>
        <Field label={rt("f_offcut_qty")} required error={error(`oq_${k}`)}>
          <Input inputMode="numeric" value={draft.qty} onChange={(e) => set({ qty: e.target.value })} />
        </Field>
      </div>
    </div>
  );
}

function ReceiveDialog({ delivery, materials, rt, onClose }: { delivery: ReceptionDelivery; materials: string[]; rt: Rt; onClose: () => void }) {
  const r = delivery.reception;
  const [complete, setComplete] = React.useState<"si" | "no">(r ? (r.complete ? "si" : "no") : "si");
  const [retales, setRetales] = React.useState<Retales>(r?.retales ?? "no");
  const [note, setNote] = React.useState(r?.note ?? "");
  const [photos, setPhotos] = React.useState<PickedPhoto[]>(r ? r.photos.map((p) => ({ ...p, preview: null })) : []);
  // Al corregir, los problemas ya anotados siguen en la entrega: aquí solo se agregan nuevos.
  const [issues, setIssues] = React.useState<IssueDraft[]>([]);
  // Retales nuevos (los ya anotados quedan en el inventario de retales).
  const [offcuts, setOffcuts] = React.useState<OffcutDraft[]>([]);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear } = useFormErrors<string>();
  const dirty = React.useRef(false);
  const touch = () => (dirty.current = true);
  const { requestClose, dialog } = useDiscardGuard(() => dirty.current, onClose);
  const problems = complete === "no";
  const hasOpenBefore = delivery.issues.length > 0;

  const save = async () => {
    const active = problems ? issues : [];
    const newOffcuts = retales === "si" ? offcuts : [];
    const ok = validate([
      ["offcuts", retales === "si" && newOffcuts.length === 0 && delivery.offcuts.length === 0, rt("err_offcuts")],
      ...newOffcuts.flatMap((o) => [
        [`om_${o.key}`, !o.material.trim(), rt("err_offcut_material")] as const,
        [`ol_${o.key}`, !(num(o.length) > 0), rt("err_offcut_size")] as const,
        [`ow_${o.key}`, !(num(o.width) > 0), rt("err_offcut_size")] as const,
        [`oq_${o.key}`, !Number.isInteger(num(o.qty)) || num(o.qty) < 1, rt("err_offcut_qty")] as const,
      ]),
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
      offcuts: newOffcuts.map((o) => ({ material: o.material.trim(), thicknessMm: num(o.thickness) > 0 ? num(o.thickness) : null, lengthMm: num(o.length), widthMm: num(o.width), qty: num(o.qty) })),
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
        {/* Cada pregunta con lo suyo justo debajo (Carlos, 16 dic): «Con problemas» → los problemas; «Trajo retales: Sí» →
            sus medidas. Después las fotos y, al final, las notas. */}
        <div className="flex flex-col gap-5">
          <FormSection
            icon={PackageCheck}
            title={rt("sec_result")}
            error={error("issues")}
          >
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
            {problems && <p className="-mt-1 text-xs text-muted-foreground first-letter:uppercase">{rt("issues_note")}</p>}
            {problems &&
              issues.map((i, n) => (
                <div key={i.key} className="flex flex-col gap-3 rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">{rt("issue_n", { n: n + 1 })}</span>
                    {(issues.length > 1 || hasOpenBefore) && (
                      <RemoveButton label={rt("remove_issue")} onClick={() => setIssues((l) => l.filter((x) => x.key !== i.key))} />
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
            {/* Debajo del último, como «Agregar muestra»: se agrega donde se está escribiendo. */}
            {problems && (
                <Button
                  className="self-start"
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
            )}
          </FormSection>

          <FormSection
            icon={Ruler}
            title={rt("sec_offcuts")}
            error={error("offcuts")}
          >
            <Field label={rt("f_retales")} required>
              <SegmentedFilter
                value={retales}
                onChange={(v) => {
                  touch();
                  setRetales(v);
                  clear("offcuts");
                  // Trajo retales: ya aparece el primero para anotar sus medidas.
                  if (v === "si" && offcuts.length === 0 && delivery.offcuts.length === 0) setOffcuts([newOffcut(1)]);
                }}
                fill
                options={[
                  { value: "si", label: rt("opt_si") },
                  { value: "no", label: rt("opt_no") },
                  { value: "na", label: rt("opt_na") },
                ]}
              />
            </Field>
            {retales === "si" && (
              <>
                <p className="-mt-1 text-xs text-muted-foreground first-letter:uppercase">{rt("offcuts_note")}</p>
              {delivery.offcuts.length > 0 && (
                <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {delivery.offcuts.map((o, i) => (
                    <li key={i}>
                      {o.qty} × {o.material} · {offcutSize(o)}
                    </li>
                  ))}
                </ul>
              )}
              <datalist id={`materials-${delivery.supplierRowId}`}>
                {materials.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              {offcuts.map((o, n) => (
                <OffcutFields
                  key={o.key}
                  n={delivery.offcuts.length + n + 1}
                  draft={o}
                  listId={`materials-${delivery.supplierRowId}`}
                  error={error}
                  rt={rt}
                  onChange={(next) => {
                    touch();
                    setOffcuts((l) => l.map((x) => (x.key === o.key ? next : x)));
                    for (const k of ["om", "ol", "ow", "oq"]) clear(`${k}_${o.key}`);
                  }}
                  onRemove={offcuts.length > 1 || delivery.offcuts.length > 0 ? () => setOffcuts((l) => l.filter((x) => x.key !== o.key)) : undefined}
                />
              ))}
                <Button
                  className="self-start"
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    touch();
                    setOffcuts((l) => [...l, newOffcut(Math.max(0, ...l.map((o) => o.key)) + 1)]);
                    clear("offcuts");
                  }}
                >
                  <Plus className="size-4" />
                  {rt("add_offcut")}
                </Button>
              </>
            )}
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

