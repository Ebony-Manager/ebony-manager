"use client";

import { TINTED_HEADER_CLASS, tintedHeader } from "@/components/shared/step-path";
import * as React from "react";
import { photoUrl, THUMB_WIDTH } from "@/lib/photo-url";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { formatDateCompact } from "@/lib/planilla/format";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, CircleCheck, FileText, FolderOpen, Hammer, ListChecks, MoreHorizontal, Package, Pencil, Plus, TriangleAlert, Truck, Upload, Wrench, X } from "lucide-react";
import { DrivePicker } from "@/app/(app)/diseno/drive-picker";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState, PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { Field, useField } from "@/components/shared/field";
import { FormSection } from "@/components/shared/form-section";
import type { ReceptionDelivery } from "@/types/recepcion";
import { DeliveriesBlock } from "./deliveries-block";
import { ShopFacts, ShopSummary } from "@/app/(app)/taller/produccion/shop-section";
import { PRODUCTION_STATUSES } from "@/lib/produccion/flow";
import type { ShopState } from "@/types/taller-produccion";
import { STATUS, TONE_COLOR } from "@/lib/ui/status";
import { ICON } from "@/lib/ui/concepts";
import { FileDropZone } from "@/components/shared/file-drop-zone";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { formatCents } from "@/lib/planilla/payroll-period";
import { laborAmountCents, laborTotals, orderMissing, supplierCounts } from "@/lib/produccion/missing";
import { projectPath } from "@/app/(app)/proyectos/paths";
import {
  EDITABLE_ORDER_STATUSES,
  REQUIRED_ORDER_FILES,
  SUPPLY_KINDS,
  habitualSuppliers,
  type ColorOption,
  type HardwareLine,
  type HardwareVariantOption,
  type LaborRateOption,
  LABOR_SHEET_KINDS,
  type OrderFileKind,
  type OrderSupplier,
  type ProductionOrder,
  type SupplierOption,
  type SupplyKind,
} from "@/types/produccion";
import type { ProjectItem } from "@/types/diseno";
import { ItemColors } from "@/app/(app)/diseno/item-colors";
import {
  addHardwareLineAction,
  addLaborLineAction,
  addMaterialLineAction,
  addOrderFilesAction,
  addOrderItemsAction,
  addOrderSupplierAction,
  removeOrderSupplierAction,
  reviewOrderAction,
  setSupplierDeliveryAction,
  updateOrderSupplierAction,
  deleteOrderAction,
  linkOrderFileAction,
  removeOrderFileAction,
  removeOrderItemAction,
  removeOrderLineAction,
  setOrderNoHardwareAction,
  sendOrderAction,
  startOrderUploadAction,
  withdrawOrderAction,
} from "../actions";
import { ReserveSection } from "../reserve-section";
import { t, strings } from "@/lib/i18n";
import { OrderChecklist, OrderStatusBadge, OrderSteps, itemsLabel, useTo, type To } from "../shared";
import { DriveFileLink } from "@/components/shared/drive-file-link";
import { unitLabel } from "@/lib/almacen/inventory";

/** Lo que la ventana de la orden hace después de cada cambio: volver a leer la orden (en la página, nada: la recarga sola). */
export const OrderRefresh = React.createContext<() => void>(() => undefined);

export function OrderView({
  order,
  rates,
  hardwareItems,
  freeItems,
  supplierOptions = [],
  canApprove = false,
  canWithdraw = true,
  deliveries,
  shop,
  variant = "page",
  onDeleted,
}: {
  order: ProductionOrder;
  /** Entregas al taller (Recepción): solo en la página de una orden pedida o recibida. */
  deliveries?: ReceptionDelivery[];
  /** Quién la arma y sus autorizaciones, ya en el taller. */
  shop?: ShopState;
  rates: LaborRateOption[];
  hardwareItems: HardwareVariantOption[];
  /** Ya no se usa (el color se elige con el selector de colores); se deja por compatibilidad. */
  colors?: ColorOption[];
  freeItems: ProjectItem[];
  /** Los proveedores del Directorio para escoger. */
  supplierOptions?: SupplierOption[];
  /** Tiene el permiso de aprobar órdenes (Breiner, admin). */
  canApprove?: boolean;
  /** Puede «Volver a editar» mientras está en revisión (la diseñadora; quien aprueba no ve ese botón). */
  canWithdraw?: boolean;
  /** «dialog»: dentro de la ventana flotante del tablero (sin «volver»). */
  variant?: "page" | "dialog";
  onDeleted?: () => void;
}) {
  const { lang, to } = useTo();
  const router = useRouter();
  const refresh = React.useContext(OrderRefresh);
  const [busy, setBusy] = React.useState(false);
  const [dialog, setDialog] = React.useState<"items" | "labor" | "hardware" | "materials" | null>(null);
  // null = cerrado; "new" = agregar; una fila = cambiarla.
  const [supplierEdit, setSupplierEdit] = React.useState<OrderSupplier | "new" | null>(null);
  // Agregar un proveedor ya escogido (el atajo de la reserva).
  const [supplierPreset, setSupplierPreset] = React.useState<{ supplierId: string; supplies: SupplyKind } | null>(null);
  const [returnNote, setReturnNote] = React.useState("");
  const [returnError, setReturnError] = React.useState<string | null>(null);
  // «Pedir corrección» abre la caja de lo que hay que corregir (antes estaba siempre abierta).
  const [fixing, setFixing] = React.useState(false);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const reviewing = order.status === "en_revision" && canApprove;
  const sentOn = order.sentAt ? formatDateCompact(lang, order.sentAt.slice(0, 10)) : null;
  // «Enviar a revisión» siempre se puede tocar: si falta algo, la lista «Lo que falta» se marca en rojo (y se lleva a la vista).
  const [sendTried, setSendTried] = React.useState(false);
  const checklistRef = React.useRef<HTMLDivElement>(null);
  const datesOpen = order.status === "aprobada" || order.status === "pedida";
  const editable = EDITABLE_ORDER_STATUSES.includes(order.status);
  // Después de aprobada: cómo va cada herraje (apartado por Almacén o su compra).
  const hardwareLive = order.status === "aprobada" || (PRODUCTION_STATUSES as readonly string[]).includes(order.status);
  const missing = orderMissing({ itemCount: order.items.length, fileKinds: order.files.map((f) => f.kind), laborCount: order.labor.length, hardwareOk: order.noHardware || order.hardware.length > 0, ...supplierCounts(order) });
  const colorsPending = order.items.filter((i) => i.needsPaint && !i.color?.trim()).length;

  async function act(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, okMsg?: string) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return false;
    }
    if (okMsg) toast.success(okMsg);
    refresh();
    return true;
  }

  async function remove() {
    setBusy(true);
    const res = await deleteOrderAction(order.id);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(to("deleted"));
    if (onDeleted) onDeleted();
    else router.push(projectPath(res.data, "diseno"));
  }

  const headerAction = 
          order.status === "en_revision" ? (
            canWithdraw ? (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void confirm({ title: to("withdraw_q"), message: to("withdraw_msg"), confirmLabel: to("withdraw_yes") }).then(
                    (ok) => ok && act(() => withdrawOrderAction(order.id), to("withdrawn")),
                  )
                }
              >
                <Pencil className="size-3.5" />
                {to("withdraw")}
              </Button>
            ) : null
          ) : editable ? (
            <Button
              disabled={busy}
              onClick={() => {
                if (missing.length > 0) {
                  setSendTried(true);
                  checklistRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  return;
                }
                void act(() => sendOrderAction(order.id), to("sent"));
              }}
            >
              {to("send")}
            </Button>
          ) : null;

  const itemName = (id: string | null) => (id ? (order.items.find((i) => i.itemId === id)?.name ?? "—") : to("whole_order"));
  const totals = laborTotals(order.labor);

  return (
    <div className={variant === "page" ? PAGE_CLASS : "flex flex-col gap-5"}>
      {variant === "page" ? (
        <PageHeader
          back={{ href: projectPath(order.projectId, "diseno"), label: order.projectName }}
          title={order.code}
          meta={<OrderStatusBadge status={order.status} to={to} />}
          action={headerAction}
        />
      ) : (
        // Encabezado con el color de la etapa de la orden y su recorrido (como la ficha del ítem): dónde está, a la vista.
        <div
          className={TINTED_HEADER_CLASS}
          style={tintedHeader(TONE_COLOR[STATUS[`order_${order.status}`].tone])}
        >
          <DialogHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 pr-8">
            <div className="min-w-0">
              {/* La orden se nombra por su código único (OP-001), como en Drive, los correos y el calendario. */}
              <DialogTitle className="tabular-nums">{order.code}</DialogTitle>
              <DialogDescription className="flex items-center gap-1.5">
                <ICON.project className="size-3.5 shrink-0" />
                {order.projectName}
              </DialogDescription>
            </div>
            {/* Computadora: el botón arriba a la derecha. */}
            {headerAction && <div className="hidden sm:block">{headerAction}</div>}
          </DialogHeader>
          {/* El recorrido a la izquierda, bajo el título, como en Producción y los trabajos de Taller (Carlos, 31 dic). */}
          <OrderSteps status={order.status} to={to} className="justify-start" />
          {/* Ya en el taller: quién arma, pinta y embala, con su foto, y la entrega final (lo mismo que ve Producción). */}
          {shop && (shop.assemblers.length > 0 || shop.authorizations.length > 0) && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border/60 pt-3 text-sm">
              <ShopFacts order={{ ...shop, status: order.status }} />
            </dl>
          )}
          {/* Teléfono: el botón debajo del recorrido, a todo el ancho (no queda entre el título y las etapas). */}
          {headerAction && <div className="sm:hidden [&>button]:w-full">{headerAction}</div>}
        </div>
      )}

      {order.status === "por_corregir" && order.reviewNote && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <p className="font-medium text-destructive">{to("review_note")}</p>
          <p className="whitespace-pre-line text-foreground">{order.reviewNote}</p>
        </div>
      )}

      {/* En revisión: arriba solo el aviso; los botones de quien revisa van abajo, fijos (se revisa la orden completa antes). */}
      {order.status === "en_revision" && (
        <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
          <p className="font-medium text-foreground">
            {reviewing ? to("review_waiting") : to("review_waiting_other")}
            {sentOn && <span className="font-normal text-muted-foreground"> · {to("sent_on", { d: sentOn })}</span>}
          </p>
          <p className="text-xs text-muted-foreground">{reviewing ? to("review_hint") : canWithdraw ? to("in_review_note") : to("in_review_note_other")}</p>
        </div>
      )}

      {order.status === "aprobada" && <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm font-medium text-foreground">{to("approved_note")}</p>}

      {editable ? (
        <div
          ref={checklistRef}
          className={`flex flex-col gap-1.5 rounded-lg border px-3 py-2.5 text-sm ${missing.length ? (sendTried ? "border-destructive/50 bg-destructive/5" : "border-border bg-muted/40") : "border-primary/30 bg-primary/5"}`}
        >
          {/* Lo que tiene y lo que falta, como lista de chequeo en una franja (Carlos, 4 dic: cada check a la vista, sin
              ocupar tanto). El título solo cambia cuando se intentó enviar con cosas pendientes. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className={`font-medium ${missing.length && sendTried ? "text-destructive" : "text-foreground"}`}>
              {missing.length && sendTried ? to("missing_title") : to("send_checks")}
            </p>
            <OrderChecklist missing={new Set(missing)} to={to} size="inline" flagged={sendTried} />
          </div>
          {colorsPending > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              {to("colors_pending", { n: colorsPending })} · {to("colors_pending_hint")}
            </p>
          )}
        </div>
      ) : null}

      {/* Ítems y color */}
      <FormSection
        icon={ListChecks}
        title={`${to("sec_items")} · ${itemsLabel(to, order.items.length)}`}
        note={to("sec_items_note")}
        action={
          editable && freeItems.length > 0 ? (
            <Button size="sm" variant="outline" onClick={() => setDialog("items")}>
              <Plus className="size-3.5" />
              {to("add_items")}
            </Button>
          ) : undefined
        }
      >
        {order.items.length === 0 ? (
          <EmptyState>{to("no_free_items")}</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            {order.items.map((i) => (
              <li key={i.itemId} className="flex items-start gap-3 px-3 py-2.5">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="truncate text-sm font-medium text-foreground">{i.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{[i.area, i.kind].filter(Boolean).join(" · ")}</p>
                  </div>
                  {/* El ítem lleva solo su color. Sus documentos (medidas y presentación aprobada) suelen ser uno para varios
                      ítems: van en «Documentos», una vez cada uno (Carlos, 4 dic). */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {i.needsPaint ? (
                        // Los colores son del ítem (puede llevar varios): se eligen aquí o en su ficha, y la orden los toma.
                        <ItemColors compact projectId={order.projectId} itemId={i.itemId} itemName={i.name} colors={i.itemColors} disabled={busy} onChanged={refresh} />
                      ) : (
                        <span className="py-1 text-muted-foreground">{to("no_paint")}</span>
                      )}
                  </div>
                </div>
                  {editable && (
                    <ConfirmButton
                      iconOnly
                      icon={X}
                      label={to("remove_item")}
                      confirmLabel={to("confirm_remove")}
                      disabled={busy}
                      className="shrink-0 text-muted-foreground"
                      onConfirm={() => void act(() => removeOrderItemAction(order.id, i.itemId))}
                    />
                  )}
              </li>
            ))}
          </ul>
        )}
      </FormSection>

      {/* Documentos */}
      <FormSection icon={FileText} title={to("sec_docs")}>
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
          {(["medidas", "aprobada"] as const).map((kind) => (
            <ItemDocsRow key={kind} order={order} kind={kind} to={to} />
          ))}
          {REQUIRED_ORDER_FILES.map((kind) => (
            <DocRow key={kind} order={order} kind={kind} editable={editable} to={to} />
          ))}
        </ul>
      </FormSection>

      {/* Proveedores: cada uno con su cotización y el monto; ya aprobada, la fecha de entrega. */}
      <FormSection
        icon={Truck}
        title={to("sec_suppliers")}
        note={datesOpen ? to("sec_suppliers_note_dates") : to("sec_suppliers_note")}
        action={
          editable ? (
            <Button size="sm" variant="outline" onClick={() => setSupplierEdit("new")}>
              <Plus className="size-3.5" />
              {to("add_supplier")}
            </Button>
          ) : undefined
        }
      >
        {/* Atajo: si usa tableros de la reserva de un proveedor que no está aquí, casi siempre ese mismo corta y cantea. */}
        {editable &&
          [...new Map(order.reserveUses.filter((u) => !order.suppliers.some((x) => x.supplierId === u.supplierId)).map((u) => [u.supplierId, u.supplierName])).entries()].map(([id, name]) => (
            <div key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
              <span className="text-foreground">{t(lang, strings.reservas.add_supplier_hint).replace("{name}", name)}</span>
              <Button size="sm" variant="outline" onClick={() => setSupplierPreset({ supplierId: id, supplies: "corte_canteo" })}>
                <Plus className="size-3.5" />
                {t(lang, strings.reservas.add_supplier).replace("{name}", name)}
              </Button>
            </div>
          ))}
        {order.suppliers.length === 0 ? (
          <EmptyState>{to("no_suppliers")}</EmptyState>
        ) : (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
              {order.suppliers.map((s) => (
                <DocRow
                  key={s.id}
                  order={order}
                  kind="cotizacion_proveedor"
                  supplierRowId={s.id}
                  editable={editable}
                  to={to}
                  header={
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="truncate text-sm font-medium text-foreground">{s.supplierName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.supplies === "otro" && s.suppliesNote ? s.suppliesNote : to(`supply_${s.supplies}`)}
                        {!order.files.some((f) => f.supplierRowId === s.id) && <span className="text-destructive"> · {to("quote_missing")}</span>}
                      </p>
                    </div>
                  }
                  extra={
                    <>
                      {editable && (
                        <SupplierMenu to={to} disabled={busy} onEdit={() => setSupplierEdit(s)} onRemove={() => void act(() => removeOrderSupplierAction(s.id))} />
                      )}
                      {/* El monto al final, en su columna: queda alineado con «Total proveedores». */}
                      <span className="w-24 shrink-0 text-right text-sm font-medium tabular-nums text-foreground">{formatCents(s.amountCents)}</span>
                    </>
                  }
                  footer={
                    datesOpen ? (
                      <Field label={to("f_delivery")} className="max-w-56">
                        <Input
                          type="date"
                          defaultValue={s.deliveryDate ?? ""}
                          onBlur={(e) => {
                            const v = e.target.value || null;
                            if (v !== s.deliveryDate) void act(() => setSupplierDeliveryAction(s.id, v), to("delivery_saved"));
                          }}
                        />
                      </Field>
                    ) : null
                  }
                />
              ))}
            </ul>
            <p className="pr-3 text-right text-sm text-muted-foreground">
              {to("suppliers_total")}: <span className="tabular-nums font-semibold text-foreground">{formatCents(order.suppliers.reduce((t, s) => t + s.amountCents, 0))}</span>
            </p>
          </div>
        )}
      </FormSection>

      {shop && <ShopSummary state={shop} />}
      {deliveries && deliveries.length > 0 && <DeliveriesBlock deliveries={deliveries} />}

      {/* Mano de obra: por ahora las hojas de ebanistería y pintura como archivo (Carlos, 10 dic), hasta que la calculadora
          de metrajes se integre con los contratos. Las líneas por tarifa que ya tenía alguna orden siguen a la vista. */}
      <FormSection icon={Hammer} title={to("sec_labor")} note={to("labor_sheets_note")}>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            {LABOR_SHEET_KINDS.map((kind) => (
              <DocRow key={kind} order={order} kind={kind} editable={editable} to={to} />
            ))}
          </ul>
          {order.labor.length > 0 && (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
              {order.labor.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {l.description}
                      {l.fase && <span className="font-normal text-muted-foreground"> · {faseLabel(to, l.fase)}</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {typeLabel(to, l.contractorType)} · {itemName(l.itemId)} · {l.quantity} {l.unidad} × {formatCents(l.unitPriceCents)}
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums font-medium text-foreground">{formatCents(laborAmountCents(l))}</span>
                  {editable && (
                    <ConfirmButton
                      iconOnly
                      icon={X}
                      label={to("remove_line")}
                      confirmLabel={to("confirm_remove")}
                      disabled={busy}
                      className="shrink-0 text-muted-foreground"
                      onConfirm={() => void act(() => removeOrderLineAction("production_order_labor", l.id))}
                    />
                  )}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-end gap-x-5 text-sm">
              {[...totals].map(([type, cents]) => (
                <span key={type} className="text-muted-foreground">
                  {to("total_type", { type: typeLabel(to, type) })}: <span className="tabular-nums font-semibold text-foreground">{formatCents(cents)}</span>
                </span>
              ))}
            </div>
          </div>
          )}
      </FormSection>

      {/* Herrajes */}
      <FormSection
        icon={Wrench}
        title={to("sec_hardware")}
        note={to("sec_hardware_note")}
        action={
          editable ? (
            <Button size="sm" variant="outline" onClick={() => setDialog("hardware")}>
              <Plus className="size-3.5" />
              {to("add_line")}
            </Button>
          ) : undefined
        }
      >
        {order.hardware.length === 0 ? (
          // Herrajes es requisito para enviar: si el proyecto no lleva, se marca «No aplica» (que no se escape montarlos).
          editable ? (
            <div className="flex flex-col gap-2">
              {!order.noHardware && <EmptyState>{to("no_hardware")}</EmptyState>}
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={order.noHardware}
                  disabled={busy}
                  onChange={(e) => void act(() => setOrderNoHardwareAction(order.id, e.target.checked))}
                />
                {to("hw_not_applicable")}
              </label>
            </div>
          ) : (
            <EmptyState>{order.noHardware ? to("hw_not_applicable_done") : to("no_hardware")}</EmptyState>
          )
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            {order.hardware.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{h.description}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {h.source === "inventario" ? to("src_inventario") : to("src_especial")}
                    {h.supplierId ? ` · ${supplierOptions.find((s) => s.id === h.supplierId)?.name ?? ""}` : ""}
                    {h.notes ? ` · ${h.notes}` : ""}
                  </p>
                  {hardwareLive && <HardwareStatus line={h} to={to} />}
                </div>
                <span className="shrink-0 tabular-nums text-foreground">
                  {/* «8 unidades», «1 rollo»: igual que en Almacén → Apartados. */}
                  {h.quantity} {unitLabel(h.unit, h.quantity, lang)}
                </span>
                {editable && (
                  <ConfirmButton
                    iconOnly
                    icon={X}
                    label={to("remove_line")}
                    confirmLabel={to("confirm_remove")}
                    disabled={busy}
                    className="shrink-0 text-muted-foreground"
                    onConfirm={() => void act(() => removeOrderLineAction("production_order_hardware", h.id))}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </FormSection>

      {/* Tableros de reserva: lo que la orden usa de las reservas (se descuentan al momento). */}
      <ReserveSection order={order} editable={editable} onChanged={refresh} />

      {editable && (
        <div className="flex justify-start border-t border-border pt-3">
          <ConfirmButton className="text-muted-foreground" label={to("delete")} confirmLabel={to("confirm_delete")} disabled={busy} onConfirm={() => void remove()} />
        </div>
      )}

      <AddItemsDialog open={dialog === "items"} orderId={order.id} freeItems={freeItems} onClose={() => setDialog(null)} />
      <LaborDialog open={dialog === "labor"} order={order} rates={rates} onClose={() => setDialog(null)} />
      {/* La barra de quien revisa (Breiner, admin): fija abajo mientras baja revisando. «Pedir corrección» abre la caja. */}
      {reviewing && (
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-2 rounded-lg border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
          {fixing && (
            <Field label={to("review_note")} required error={returnError ?? undefined}>
              <Textarea
                rows={2}
                autoFocus
                value={returnNote}
                onChange={(e) => {
                  setReturnNote(e.target.value);
                  setReturnError(null);
                }}
                placeholder={to("return_note_ph")}
              />
            </Field>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {fixing ? (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setFixing(false);
                    setReturnError(null);
                  }}
                >
                  {to("cancel")}
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                    if (!returnNote.trim()) return void setReturnError(to("err_return_note"));
                    void act(() => reviewOrderAction(order.id, false, returnNote), to("returned")).then((ok) => {
                      if (ok) {
                        setReturnNote("");
                        setFixing(false);
                      }
                    });
                  }}
                >
                  {to("send_fix")}
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" disabled={busy} onClick={() => setFixing(true)}>
                  <TriangleAlert className="size-3.5" />
                  {to("return_fix")}
                </Button>
                <Button className="bg-success text-white hover:bg-success/90" disabled={busy} onClick={() => void act(() => reviewOrderAction(order.id, true, ""), to("approved"))}>
                  <CircleCheck className="size-3.5" />
                  {to("approve")}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {confirmDialog}
      <HardwareDialog open={dialog === "hardware"} orderId={order.id} items={hardwareItems} suppliers={supplierOptions} onClose={() => setDialog(null)} />
      <MaterialDialog open={dialog === "materials"} orderId={order.id} onClose={() => setDialog(null)} />
      <SupplierDialog
        open={supplierEdit !== null || supplierPreset !== null}
        orderId={order.id}
        current={supplierEdit === "new" ? null : supplierEdit}
        preset={supplierPreset}
        options={supplierOptions}
        onClose={() => {
          setSupplierEdit(null);
          setSupplierPreset(null);
        }}
      />
    </div>
  );
}

const typeLabel = (to: To, type: string) => (type === "ebanista" ? to("type_ebanista") : type === "pintor" ? to("type_pintor") : type);
const faseLabel = (to: To, fase: string) => (fase === "armado" ? to("fase_armado") : fase === "instalacion" ? to("fase_instalacion") : fase);

/** Sube archivos a la carpeta de la orden en Drive (directo del navegador) y los registra. Devuelve si subió alguno. */
async function uploadOrderFiles(orderId: string, picked: File[], kind: OrderFileKind, supplierRowId: string | null, to: To): Promise<boolean> {
  const done = [];
  for (const file of picked) {
    const type = file.type || "application/octet-stream";
    const session = await startOrderUploadAction(orderId, file.name, type, file.size);
    if (!session.ok) {
      toast.error(to("upload_failed", { name: file.name, error: session.error }), { duration: 8000 });
      continue;
    }
    try {
      const res = await fetch(session.data, { method: "PUT", headers: { "Content-Type": type }, body: file });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json().catch(() => null)) as { id?: string } | null;
      if (!json?.id) throw new Error("Drive no devolvió el archivo");
      done.push({ driveFileId: json.id, name: file.name, mimeType: file.type || null, sizeBytes: file.size, kind, supplierRowId });
    } catch (err) {
      toast.error(to("upload_failed", { name: file.name, error: err instanceof Error ? err.message : "Error" }), { duration: 8000 });
    }
  }
  if (!done.length) return false;
  const res = await addOrderFilesAction(orderId, done);
  if (!res.ok) {
    toast.error(res.error);
    return false;
  }
  return true;
}

/** Un tipo de documento: sus archivos (abrir / quitar) y el botón para subir. */
/**
 * La hoja de medidas o la presentación aprobada de los ítems, una vez cada archivo (casi siempre es uno solo para todos).
 * Si un archivo es de solo algunos ítems, se dice de cuáles; si a un ítem le falta, también. Vienen de Diseño: aquí no se suben.
 */
function ItemDocsRow({ order, kind, to }: { order: ProductionOrder; kind: "medidas" | "aprobada"; to: To }) {
  const files = new Map<string, { name: string; items: string[] }>();
  for (const i of order.items)
    for (const f of i.files.filter((x) => x.kind === kind)) {
      const cur = files.get(f.driveFileId) ?? { name: f.name, items: [] };
      if (!cur.items.includes(i.name)) cur.items.push(i.name);
      files.set(f.driveFileId, cur);
    }
  const missing = order.items.filter((i) => !i.files.some((f) => f.kind === kind)).map((i) => i.name);
  return (
    <li className="flex flex-col gap-1.5 px-3 py-2.5">
      <p className="text-sm font-medium text-foreground">
        {kind === "medidas" ? to("file_medidas") : to("file_aprobada")}
        <span className="font-normal text-muted-foreground"> · {to("from_items")}</span>
      </p>
      {[...files.entries()].map(([id, f]) => (
        <DriveFileLink key={id} id={id} name={f.name} className="flex min-w-0 items-center gap-2 text-sm text-primary hover:underline">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{f.name}</span>
          {f.items.length < order.items.length && <span className="shrink-0 text-xs text-muted-foreground">({f.items.join(", ")})</span>}
        </DriveFileLink>
      ))}
      {missing.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {files.size === 0 ? to("no_item_files") : to("missing_in", { names: missing.join(", ") })}
        </p>
      )}
    </li>
  );
}

function DocRow({
  order,
  kind,
  editable,
  to,
  supplierRowId = null,
  header,
  extra,
  footer,
}: {
  order: ProductionOrder;
  kind: OrderFileKind;
  editable: boolean;
  to: To;
  /** La cotización de un proveedor: sus archivos van con su fila. */
  supplierRowId?: string | null;
  /** En lugar del nombre del documento (la fila del proveedor). */
  header?: React.ReactNode;
  /** Botones al final de la fila (cambiar / quitar el proveedor). */
  extra?: React.ReactNode;
  /** Debajo de los archivos (la fecha de entrega). */
  footer?: React.ReactNode;
}) {
  const refresh = React.useContext(OrderRefresh);
  const [picking, setPicking] = React.useState(false);

  async function link(driveFileId: string) {
    setPicking(false);
    setUploading(true);
    const res = await linkOrderFileAction(order.id, kind, driveFileId, supplierRowId);
    setUploading(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(to("linked"));
    refresh();
  }
  const ref = React.useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = React.useState(false);
  const files = order.files.filter((f) => f.kind === kind && (f.supplierRowId ?? null) === supplierRowId);
  const required = REQUIRED_ORDER_FILES.includes(kind);

  async function upload(picked: File[]) {
    if (!picked.length) return;
    setUploading(true);
    if (await uploadOrderFiles(order.id, picked, kind, supplierRowId, to)) {
      toast.success(to("uploaded"));
      refresh();
    }
    setUploading(false);
  }

  async function removeFile(id: string) {
    const res = await removeOrderFileAction(id);
    if (!res.ok) toast.error(res.error);
    else refresh();
  }

  return (
    <li className="flex flex-col gap-1.5 px-3 py-2.5">
      <div className="flex items-center gap-2">
        {header ?? (
          <p className="min-w-0 flex-1 text-sm font-medium text-foreground">
            {to(`doc_${kind}`)}
            {/* Espacio que no se corta: el asterisco nunca queda solo en otra línea. Solo mientras falta (Carlos, 4 dic). */}
            {required && files.length === 0 && <span className="text-destructive">{"\u00a0*"}</span>}
          </p>
        )}
        {editable && (
          <>
            <input
              ref={ref}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                e.target.value = "";
                void upload(picked);
              }}
            />
            {files.length === 0 ? (
              // Vacío: las dos formas a la vista, porque es lo que hay que hacer.
              <>
                <Button size="sm" variant="outline" className="h-8" disabled={uploading} onClick={() => setPicking(true)}>
                  <FolderOpen className="size-3.5" />
                  {to("drive")}
                </Button>
                <Button size="sm" variant="outline" className="h-8" disabled={uploading} onClick={() => ref.current?.click()}>
                  <Upload className="size-3.5" />
                  {uploading ? to("uploading") : to("upload")}
                </Button>
              </>
            ) : (
              // Ya tiene archivo: un solo botón chico para agregar otro (Carlos, 4 dic).
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" disabled={uploading}>
                    <Plus className="size-3.5" />
                    {uploading ? to("uploading") : to("add_file")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => window.setTimeout(() => setPicking(true), 0)}>
                    <FolderOpen className="size-3.5" />
                    {to("drive")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => window.setTimeout(() => ref.current?.click(), 0)}>
                    <Upload className="size-3.5" />
                    {to("upload")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <DrivePicker projectId={order.projectId} open={picking} onPick={(f) => void link(f.id)} onClose={() => setPicking(false)} />
          </>
        )}
        {extra}
      </div>
      {files.map((f) => (
        <div key={f.id} className="flex items-center gap-2 text-sm">
          <FileText className="size-4 shrink-0 text-muted-foreground" />
          <DriveFileLink id={f.driveFileId} name={f.name} className="min-w-0 flex-1 truncate text-primary hover:underline">
            {f.name}
          </DriveFileLink>
          {editable && (
            <ConfirmButton iconOnly icon={X} label={to("remove_file")} confirmLabel={to("confirm_remove")} className="shrink-0 text-muted-foreground" onConfirm={() => void removeFile(f.id)} />
          )}
        </div>
      ))}
      {/* Ya sin poder editar: que se note que falta, en vez de un renglón vacío. */}
      {!editable && files.length === 0 && <p className="text-xs text-muted-foreground">{to("no_file_yet")}</p>}
      {footer}
    </li>
  );
}

/**
 * «…» de un proveedor de la orden: cambiarlo o quitarlo. Quitar pide un segundo toque (como `ConfirmButton`): el
 * primero deja el menú abierto con «Sí, quitar» en rojo.
 */
function SupplierMenu({ to, disabled, onEdit, onRemove }: { to: To; disabled: boolean; onEdit: () => void; onRemove: () => void }) {
  const [armed, setArmed] = React.useState(false);
  return (
    <DropdownMenu onOpenChange={(o) => !o && setArmed(false)}>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="size-8 shrink-0 text-muted-foreground" disabled={disabled} aria-label={to("more_actions")} title={to("more_actions")}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => window.setTimeout(onEdit, 0)}>
          <Pencil className="size-3.5" />
          {to("edit_supplier")}
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onSelect={(e) => {
            if (!armed) {
              e.preventDefault();
              setArmed(true);
              return;
            }
            onRemove();
          }}
        >
          <X className="size-3.5" />
          {armed ? to("confirm_remove") : to("remove_line")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Agregar a la orden más ítems aprobados del proyecto. */
function AddItemsDialog({ open, orderId, freeItems, onClose }: { open: boolean; orderId: string; freeItems: ProjectItem[]; onClose: () => void }) {
  const refresh = React.useContext(OrderRefresh);
  const { to } = useTo();
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"items">();

  /* eslint-disable react-hooks/set-state-in-effect -- limpia al abrir. */
  React.useEffect(() => {
    if (!open) return;
    setPicked(new Set());
    reset();
  }, [open, reset]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate([["items", picked.size === 0, to("err_items")]])) return;
    setSaving(true);
    const res = await addOrderItemsAction(orderId, [...picked]);
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(to("saved"));
    refresh();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{to("add_items")}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <FormSection icon={ListChecks} title={to("sec_items")} error={error("items")}>
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {freeItems.map((i) => (
                <li key={i.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm select-none">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={picked.has(i.id)}
                      onChange={() => {
                        setPicked((s) => {
                          const n = new Set(s);
                          if (n.has(i.id)) n.delete(i.id);
                          else n.add(i.id);
                          return n;
                        });
                        clear("items");
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-foreground">{i.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[i.area, i.kind].filter(Boolean).join(" · ")}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </FormSection>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              {to("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? to("saving") : to("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const ORDER_ALL = "__order__";

/** Una línea de mano de obra: la tarifa, el ítem (o toda la orden) y la cantidad; el monto lo calcula la app. */
function LaborDialog({ open, order, rates, onClose }: { open: boolean; order: ProductionOrder; rates: LaborRateOption[]; onClose: () => void }) {
  const refresh = React.useContext(OrderRefresh);
  const { to } = useTo();
  const [rateId, setRateId] = React.useState("");
  const [itemId, setItemId] = React.useState(ORDER_ALL);
  const [qty, setQty] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"rate" | "qty">();

  /* eslint-disable react-hooks/set-state-in-effect -- limpia al abrir. */
  React.useEffect(() => {
    if (!open) return;
    setRateId("");
    setItemId(ORDER_ALL);
    setQty("");
    reset();
  }, [open, reset]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const { requestClose, dialog } = useDiscardGuard(() => !!rateId || !!qty, onClose);
  const rate = rates.find((r) => r.id === rateId);
  const quantity = Number(qty.replace(",", "."));
  const groups = [...new Set(rates.map((r) => r.contractorType))];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate([["rate", !rateId, to("err_rate")], ["qty", !(quantity > 0), to("err_quantity")]])) return;
    setSaving(true);
    const res = await addLaborLineAction(order.id, { rateId, itemId: itemId === ORDER_ALL ? null : itemId, quantity });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(to("saved"));
    refresh();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && void requestClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{to("labor_title")}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <Field label={to("f_rate")} required error={error("rate")}>
            <RateSelect
              value={rateId}
              onChange={(v) => {
                setRateId(v);
                clear("rate");
              }}
              rates={rates}
              groups={groups}
              to={to}
            />
          </Field>
          <Field label={to("f_item")}>
            <ItemSelect value={itemId} onChange={setItemId} order={order} to={to} />
          </Field>
          <Field label={rate ? `${to("f_quantity")} (${rate.unidad})` : to("f_quantity")} required error={error("qty")}>
            <Input
              inputMode="decimal"
              value={qty}
              onChange={(e) => {
                setQty(e.target.value);
                clear("qty");
              }}
              placeholder="0"
            />
          </Field>
          {rate && quantity > 0 && (
            <p className="text-right text-sm text-muted-foreground">
              {quantity} × {formatCents(rate.precioCents)} = <span className="font-semibold text-foreground">{formatCents(laborAmountCents({ quantity, unitPriceCents: rate.precioCents }))}</span>
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => void requestClose()}>
              {to("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? to("saving") : to("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

function RateSelect({ value, onChange, rates, groups, to }: { value: string; onChange: (v: string) => void; rates: LaborRateOption[]; groups: string[]; to: To }) {
  const field = useField();
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger id={field?.id} aria-invalid={field?.invalid || undefined} className="w-full">
        <SelectValue placeholder={to("pick_rate")} />
      </SelectTrigger>
      <SelectContent>
        {groups.map((g) => (
          <SelectGroup key={g}>
            <SelectLabel className="capitalize">{typeLabel(to, g)}</SelectLabel>
            {rates
              .filter((r) => r.contractorType === g)
              .map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.descripcion}
                  {r.fase ? ` · ${faseLabel(to, r.fase)}` : ""} · {formatCents(r.precioCents)}/{r.unidad}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

function ItemSelect({ value, onChange, order, to }: { value: string; onChange: (v: string) => void; order: ProductionOrder; to: To }) {
  const field = useField();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={field?.id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ORDER_ALL}>{to("whole_order")}</SelectItem>
        {order.items.map((i) => (
          <SelectItem key={i.itemId} value={i.itemId}>
            {[i.area, i.name].filter(Boolean).join(" · ")}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Un herraje: del inventario (lo prepara Almacén) o de compra especial. */
function HardwareDialog({
  open,
  orderId,
  items,
  suppliers,
  onClose,
}: {
  open: boolean;
  orderId: string;
  items: HardwareVariantOption[];
  suppliers: SupplierOption[];
  onClose: () => void;
}) {
  const refresh = React.useContext(OrderRefresh);
  const { to } = useTo();
  const [source, setSource] = React.useState<"inventario" | "especial">("inventario");
  const [itemId, setItemId] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [supplierId, setSupplierId] = React.useState("");
  const [qty, setQty] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"item" | "description" | "supplier" | "qty">();
  // Los de herrajes (del Directorio o ya usados para herrajes) primero; después el resto.
  const supplierList = React.useMemo(() => {
    const habitual = habitualSuppliers(suppliers, "herrajes");
    const ids = new Set(habitual.map((o) => o.id));
    return [...habitual, ...suppliers.filter((o) => !ids.has(o.id))];
  }, [suppliers]);

  /* eslint-disable react-hooks/set-state-in-effect -- limpia al abrir. */
  React.useEffect(() => {
    if (!open) return;
    setSource("inventario");
    setItemId("");
    setDescription("");
    setSupplierId("");
    setQty("");
    setNotes("");
    reset();
  }, [open, reset]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const { requestClose, dialog } = useDiscardGuard(() => !!itemId || !!description.trim() || !!supplierId || !!qty || !!notes.trim(), onClose);
  const quantity = Number(qty.replace(",", "."));
  const categories = [...new Set(items.map((i) => i.category ?? ""))];
  const picked = source === "inventario" ? items.find((i) => i.variantId === itemId) : undefined;
  const unit = picked?.unit ?? null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !validate([
        ["item", source === "inventario" && !itemId, to("err_inventory_item")],
        ["description", source === "especial" && !description.trim(), to("err_description")],
        ["supplier", source === "especial" && !supplierId, to("err_supplier")],
        ["qty", !(quantity > 0), to("err_quantity")],
      ])
    )
      return;
    setSaving(true);
    const res = await addHardwareLineAction(orderId, {
      source,
      inventoryItemId: null,
      variantId: source === "inventario" ? itemId : null,
      supplierId: source === "especial" ? supplierId : null,
      description,
      quantity,
      unit: unit ?? null,
      notes: notes || null,
    });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(to("saved"));
    refresh();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && void requestClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{to("hardware_title")}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <SegmentedFilter
            fill
            value={source}
            onChange={(v) => {
              setSource(v);
              clear("item");
              clear("description");
              clear("supplier");
            }}
            options={[
              { value: "inventario" as const, label: to("src_inventario") },
              { value: "especial" as const, label: to("src_especial") },
            ]}
          />
          {source === "inventario" ? (
            <Field label={to("f_inventory_item")} required error={error("item")}>
              <InventorySelect
                value={itemId}
                onChange={(v) => {
                  setItemId(v);
                  clear("item");
                }}
                items={items}
                categories={categories}
                placeholder={to("f_inventory_item")}
              />
              {picked && (
                <span className="mt-2 flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-2">
                  <ItemThumb path={picked.photoPath} name={picked.name} className="size-24" />
                  <span className="text-sm">
                    <span className="block font-medium text-foreground">{picked.name}</span>
                    {picked.variant && <span className="block text-muted-foreground">{picked.variant}</span>}
                  </span>
                </span>
              )}
            </Field>
          ) : (
            <>
              <Field label={to("f_description")} required error={error("description")}>
                <Input
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    clear("description");
                  }}
                  placeholder={to("f_description_ph")}
                />
              </Field>
              {/* La solicitud de compra que nace al aprobar la orden llega a Compras con este proveedor. */}
              <Field label={to("f_supplier")} required error={error("supplier")}>
                <SupplierSelect
                  value={supplierId}
                  onChange={(v) => {
                    setSupplierId(v);
                    clear("supplier");
                  }}
                  options={supplierList}
                  placeholder={to("f_supplier_ph")}
                />
              </Field>
            </>
          )}
          <Field label={unit ? `${to("f_quantity")} (${unit})` : to("f_quantity")} required error={error("qty")}>
            <Input
              inputMode="decimal"
              value={qty}
              onChange={(e) => {
                setQty(e.target.value);
                clear("qty");
              }}
              placeholder="0"
            />
          </Field>
          <Field label={to("f_notes")}>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => void requestClose()}>
              {to("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? to("saving") : to("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

/** Cómo va un herraje: del inventario, si Almacén ya lo apartó (y dónde); especial, cómo va su compra. Sin costo. */
function HardwareStatus({ line: h, to }: { line: HardwareLine; to: To }) {
  const where = h.locations ? ` · ${h.locations}` : "";
  let badge: React.ReactNode;
  if (h.source === "inventario") {
    if (h.reservedQty >= h.quantity) badge = <StatusBadge status="stored_en_almacen">{to("hw_apartado") + where}</StatusBadge>;
    else if (h.reservedQty > 0)
      badge = <StatusBadge status="purchase_parcial">{to("hw_apartado_parcial", { n: String(h.reservedQty), total: String(h.quantity) }) + where}</StatusBadge>;
    else badge = <StatusBadge status="purchase_pendiente">{to("hw_por_apartar")}</StatusBadge>;
  } else if (h.requestStatus === "recibido") badge = <StatusBadge status="purchase_recibido">{to("hw_recibido") + where}</StatusBadge>;
  else if (h.requestStatus === "pedido") badge = <StatusBadge status="purchase_pedido">{to("hw_pedido")}</StatusBadge>;
  else if (h.requestStatus === "cancelado") badge = <StatusBadge status="purchase_cancelado">{to("hw_cancelado")}</StatusBadge>;
  else badge = <StatusBadge status="purchase_pendiente">{to("hw_en_compra")}</StatusBadge>;
  // Del inventario y falta algo: si ya se pidió lo que faltaba, también se dice.
  const extra =
    h.source === "inventario" && h.reservedQty < h.quantity && (h.requestStatus === "pendiente" || h.requestStatus === "pedido") ? (
      <StatusBadge status="purchase_pedido">{to("hw_falta_pedida")}</StatusBadge>
    ) : null;
  return (
    // Dónde quedó lo apartado lo escribe Almacén y puede ser largo: la etiqueta pasa a otra línea en vez de salirse de
    // la tarjeta (en el teléfono se salía).
    <div className="mt-1 flex min-w-0 flex-wrap gap-1 [&>*]:max-w-full [&>*]:text-left [&>*]:whitespace-normal">
      {badge}
      {extra}
    </div>
  );
}

function InventorySelect({
  value,
  onChange,
  items,
  categories,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  items: HardwareVariantOption[];
  categories: string[];
  placeholder: string;
}) {
  const field = useField();
  const { to } = useTo();
  const [open, setOpen] = React.useState(false);
  const current = items.find((i) => i.variantId === value);
  // Con buscador (por nombre, medida o categoría) y la foto de cada uno: en texto se confunden (brazo mecánico vs. hidráulico).
  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={field?.id}
          type="button"
          className={cn(
            "flex min-h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-1.5 text-left text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30",
            field?.invalid && "border-destructive",
          )}
        >
          {current ? (
            <span className="flex min-w-0 items-center gap-2.5">
              <ItemThumb path={current.photoPath} name={current.name} className="size-8" />
              <span className="truncate">
                {current.name}
                {current.variant ? ` · ${current.variant}` : ""}
              </span>
            </span>
          ) : (
            <span className="truncate text-muted-foreground">{placeholder}</span>
          )}
          <ChevronDown className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder={to("search_inventory")} />
          <CommandList className="max-h-80">
            <CommandEmpty>{to("search_inventory_empty")}</CommandEmpty>
            {categories.map((c) => (
              <CommandGroup key={c} heading={c || undefined}>
                {items
                  .filter((i) => (i.category ?? "") === c)
                  .map((i) => (
                    <CommandItem
                      key={i.variantId}
                      value={`${i.name} ${i.variant ?? ""} ${c} ${i.variantId}`}
                      onSelect={() => {
                        onChange(i.variantId);
                        setOpen(false);
                      }}
                    >
                      <ItemThumb path={i.photoPath} name={i.name} className="size-10" />
                      <span className="min-w-0 flex-1">
                        {i.name}
                        {i.variant ? <span className="text-muted-foreground"> · {i.variant}</span> : null}
                      </span>
                      <Check className={cn("size-3.5 shrink-0", value === i.variantId ? "opacity-100" : "opacity-0")} />
                    </CommandItem>
                  ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** La foto de un artículo del inventario (o un cuadrito con el ícono si no tiene). */
function ItemThumb({ path, name, className }: { path: string | null; name: string; className: string }) {
  if (!path) return <span className={`flex shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground ${className}`}><Package className="size-4" /></span>;
  // eslint-disable-next-line @next/next/no-img-element -- dirección propia /api/foto; next/image no aplica.
  return <img src={photoUrl("inventory-photos", path, THUMB_WIDTH)} alt={name} className={`shrink-0 rounded-md border border-border bg-white object-contain ${className}`} />;
}

/** Un material que se aparta para la orden. */
function MaterialDialog({ open, orderId, onClose }: { open: boolean; orderId: string; onClose: () => void }) {
  const refresh = React.useContext(OrderRefresh);
  const { to } = useTo();
  const [material, setMaterial] = React.useState("");
  const [qty, setQty] = React.useState("");
  const [unit, setUnit] = React.useState("lámina");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"material" | "qty">();

  /* eslint-disable react-hooks/set-state-in-effect -- limpia al abrir. */
  React.useEffect(() => {
    if (!open) return;
    setMaterial("");
    setQty("");
    setUnit("lámina");
    setNotes("");
    reset();
  }, [open, reset]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const { requestClose, dialog } = useDiscardGuard(() => !!material.trim() || !!qty || !!notes.trim(), onClose);
  const quantity = Number(qty.replace(",", "."));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate([["material", !material.trim(), to("err_material")], ["qty", !(quantity > 0), to("err_quantity")]])) return;
    setSaving(true);
    const res = await addMaterialLineAction(orderId, { material, quantity, unit, notes: notes || null });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(to("saved"));
    refresh();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && void requestClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{to("materials_title")}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <Field label={to("f_material")} required error={error("material")}>
            <Input
              value={material}
              onChange={(e) => {
                setMaterial(e.target.value);
                clear("material");
              }}
              placeholder={to("f_material_ph")}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2">
            <Field label={to("f_quantity")} required error={error("qty")}>
              <Input
                inputMode="decimal"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                  clear("qty");
                }}
                placeholder="0"
              />
            </Field>
            <Field label={to("f_unit")}>
              <Input value={unit} onChange={(e) => setUnit(e.target.value)} />
            </Field>
          </div>
          <Field label={to("f_notes")}>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => void requestClose()}>
              {to("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? to("saving") : to("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

/** Agregar o cambiar un proveedor de la orden: del Directorio, qué provee y el monto. La cotización se sube en su fila. */
function SupplierDialog({
  open,
  orderId,
  current,
  preset,
  options,
  onClose,
}: {
  open: boolean;
  orderId: string;
  current: OrderSupplier | null;
  /** Proveedor y qué provee ya escogidos (atajo desde la reserva). */
  preset?: { supplierId: string; supplies: SupplyKind } | null;
  options: SupplierOption[];
  onClose: () => void;
}) {
  const refresh = React.useContext(OrderRefresh);
  const { to } = useTo();
  const [supplierId, setSupplierId] = React.useState("");
  const [supplies, setSupplies] = React.useState<SupplyKind>("corte_canteo");
  const [note, setNote] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [quote, setQuote] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"supplier" | "note" | "amount" | "quote">();

  /* eslint-disable react-hooks/set-state-in-effect -- llena al abrir. */
  React.useEffect(() => {
    if (!open) return;
    setSupplierId(current?.supplierId ?? preset?.supplierId ?? "");
    setSupplies(current?.supplies ?? preset?.supplies ?? "corte_canteo");
    setNote(current?.suppliesNote ?? "");
    setAmount(current ? (current.amountCents / 100).toFixed(2) : "");
    setQuote(null);
    reset();
  }, [open, current, preset, reset]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const changed = current
    ? supplierId !== current.supplierId || supplies !== current.supplies || note !== (current.suppliesNote ?? "") || amount !== (current.amountCents / 100).toFixed(2)
    : !!supplierId || !!note.trim() || !!amount || !!quote;
  const { requestClose, dialog } = useDiscardGuard(() => changed, onClose);
  const cents = Math.round(Number(amount.replace(/[$,\s]/g, "")) * 100);
  const habitual = habitualSuppliers(options, supplies);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !validate([
        ["supplier", !supplierId, to("err_supplier")],
        ["note", supplies === "otro" && !note.trim(), to("err_supplies_note")],
        ["amount", !(cents > 0), to("err_amount")],
        // Al agregar, la cotización va de una vez; al cambiar, se puede subir otra aquí o en su fila.
        ["quote", !current && !quote, to("err_quote")],
      ])
    )
      return;
    setSaving(true);
    const input = { supplierId, supplies, suppliesNote: note, amountCents: cents };
    const res = current ? await updateOrderSupplierAction(current.id, input) : await addOrderSupplierAction(orderId, input);
    if (!res.ok) {
      setSaving(false);
      return void toast.error(res.error);
    }
    const rowId = current ? current.id : (res.data as string);
    // La cotización: si no sube, el proveedor queda guardado y la fila dice «Falta su cotización» para reintentar.
    const uploaded = quote ? await uploadOrderFiles(orderId, [quote], "cotizacion_proveedor", rowId, to) : true;
    setSaving(false);
    if (uploaded) toast.success(to("supplier_saved"));
    refresh();
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && void requestClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{current ? to("edit_supplier") : to("add_supplier")}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <Field label={to("f_supplies")} required>
            <SegmentedFilter
              fill
              value={supplies}
              onChange={(v) => {
                setSupplies(v);
                clear("note");
              }}
              options={SUPPLY_KINDS.map((k) => ({ value: k, label: to(`supply_${k}`) }))}
            />
          </Field>
          <Field label={to("f_supplier")} required error={error("supplier")}>
            <div className="flex flex-col gap-2">
              {/* Los de siempre para eso (del Directorio por su rubro, los más usados primero), a un toque; los demás en la lista. */}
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
              <SupplierSelect
                value={habitual.some((o) => o.id === supplierId) ? "" : supplierId}
                onChange={(v) => {
                  setSupplierId(v);
                  clear("supplier");
                }}
                options={options}
                placeholder={habitual.length > 0 ? to("f_supplier_other") : to("f_supplier_ph")}
              />
            </div>
          </Field>
          {supplies === "otro" && (
            <Field label={to("f_supplies_note")} required error={error("note")}>
              <Input
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  clear("note");
                }}
                placeholder={to("f_supplies_note_ph")}
              />
            </Field>
          )}
          <Field label={to("f_amount")} required error={error("amount")}>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                clear("amount");
              }}
              placeholder="0.00"
            />
          </Field>
          <Field label={to("f_quote")} required={!current} error={error("quote")}>
            <FileDropZone
              accept="application/pdf,image/*"
              label={quote ? quote.name : current ? to("quote_replace") : to("quote_pick")}
              hint={to("quote_hint")}
              disabled={saving}
              onFiles={(files) => {
                setQuote(files[0] ?? null);
                clear("quote");
              }}
            />
          </Field>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => void requestClose()}>
              {to("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? to("saving") : to("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {dialog}
    </Dialog>
  );
}

function SupplierSelect({ value, onChange, options, placeholder }: { value: string; onChange: (v: string) => void; options: SupplierOption[]; placeholder: string }) {
  const field = useField();
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger id={field?.id} aria-invalid={field?.invalid || undefined} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
