"use client";

import * as React from "react";
import { ChevronRight, Clock, Palette, UserCheck, UserRound } from "lucide-react";

import { EmptyState, PAGE_CLASS, PageHeader, SubTabs } from "@/components/shared/page-header";
import { ListGroupHeader } from "@/components/shared/list-group-header";
import { BoardColumn, BoardColumnEmpty, boardCardAccent } from "@/components/shared/board-column";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { STATUS, TONE_COLOR, TONE_TEXT } from "@/lib/ui/status";
import { ICON } from "@/lib/ui/concepts";
import { projectPath } from "@/app/(app)/proyectos/paths";
import { Factory } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { t, strings } from "@/lib/i18n";
import { DESIGN_STAGES, STAGE_LATE_DAYS, type BoardItem, type DesignerOption, type ItemStage } from "@/types/diseno";
import { DESIGN_ORDER_STATUSES, type OrderSummary } from "@/types/produccion";
import { OrderCardBody, OrderStatusBadge, useTo } from "./orden/shared";
import { OrderDialog } from "./orden/order-dialog";
import { BlockDialog } from "./stage-panel";
import { toBlocks, type Block } from "@/lib/diseno/blocks";
import { hasStepFile } from "@/lib/diseno/steps";
import { CircleCheck } from "lucide-react";
import { STAGE_STEP } from "@/lib/diseno/steps";
import { formatDateCompact } from "@/lib/planilla/format";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { StatusBadge } from "@/components/shared/status-badge";
import { photoUrl, THUMB_WIDTH } from "@/lib/photo-url";
import { ItemFeatureIcons, daysInStage, daysLabel, isLate, stageLabel, useTd } from "./shared";
import { ItemDialog } from "./item-dialog";

type Scope = "mine" | "all";
const ALL = "__all__";

type ProjectTab = { id: string; name: string; count: number; late: boolean; oldest: string };

type Card = { projectId: string; projectName: string; stageSince: string; late: boolean };

/** Los proyectos de una lista de tarjetas: los que tienen algo atrasado primero; después, el que espera hace más tiempo. */
function projectsOf(items: Card[]): ProjectTab[] {
  const map = new Map<string, ProjectTab>();
  for (const i of items) {
    const p = map.get(i.projectId) ?? { id: i.projectId, name: i.projectName, count: 0, late: false, oldest: i.stageSince };
    p.count += 1;
    p.late ||= i.late;
    if (i.stageSince < p.oldest) p.oldest = i.stageSince;
    map.set(i.projectId, p);
  }
  return [...map.values()].sort((a, b) => Number(b.late) - Number(a.late) || a.oldest.localeCompare(b.oldest) || a.name.localeCompare(b.name));
}

function Count({ n }: { n: number }) {
  return <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">{n}</span>;
}
const SCOPE_KEY = "diseno.scope";
/** Ítems que se ven en la tarjeta de un bloque; más de eso, «+n más» (abre el bloque). */
const ITEM_ROWS = 6;

function readScope(): Scope | null {
  try {
    const v = window.localStorage.getItem(SCOPE_KEY);
    return v === "mine" || v === "all" ? v : null;
  } catch {
    return null;
  }
}
function saveScope(v: Scope) {
  try {
    window.localStorage.setItem(SCOPE_KEY, v);
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

/**
 * Diseño: los ítems en columnas por etapa (Por medir → En diseño → Con el cliente → Aprobado). Cada diseñadora ve
 * sus proyectos; gerencia ve todos. Lo que lleva más de 7 días en la misma etapa sale en rojo y arriba.
 */
type Column = ItemStage | "orders";
const COLUMNS: readonly Column[] = [...DESIGN_STAGES, "orders"];
const ORDER_LATE_DAYS = STAGE_LATE_DAYS;

export function DesignBoard({
  items: allItems,
  orders: allOrders,
  myProjectIds,
  myEmployeeId,
}: {
  items: BoardItem[];
  /** Las órdenes de producción de los proyectos activos (todas: para saber qué ítems ya tienen orden). */
  orders: OrderSummary[];
  myProjectIds: string[];
  myEmployeeId: string | null;
}) {
  const { td } = useTd();
  const { lang, to } = useTo();
  // Un ítem que ya entró en una orden sale de su columna: se ve dentro de la tarjeta de su orden.
  const taken = new Set(allOrders.flatMap((o) => o.itemIds));
  const items = allItems.filter((i) => !taken.has(i.id));
  const designOrders = allOrders.filter((o) => DESIGN_ORDER_STATUSES.includes(o.status));
  // El admin ve siempre todo (sin «Mis ítems / Todos»; Carlos, 3 dic): el filtro es para las diseñadoras.
  const { role, modules } = useAuth();
  // Quien aprueba (Breiner, admin) ve arriba las órdenes que esperan su revisión.
  const approver = role === "admin" || modules.includes("diseno_aprobar");
  const hasMine = role !== "admin" && (myProjectIds.length > 0 || (!!myEmployeeId && items.some((i) => i.designerId === myEmployeeId)));
  const [scope, setScope] = React.useState<Scope>(hasMine ? "mine" : "all");
  const [column, setColumn] = React.useState<Column>("por_medir");
  const [openId, setOpenId] = React.useState<string | null>(null);
  // La orden de producción abierta en su ventana flotante.
  const [orderId, setOrderId] = React.useState<string | null>(null);
  // El bloque abierto (su panel: documentos, ítems y el paso).
  const [blockFor, setBlockFor] = React.useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- se lee el navegador una vez al abrir. */
  React.useEffect(() => {
    // Quien tiene ítems o proyectos suyos (las diseñadoras) entra siempre en «Mis ítems»; el resto, en lo último que eligió.
    if (hasMine) return;
    const saved = readScope();
    if (saved === "all") setScope(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir.
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const mine = React.useMemo(() => new Set(myProjectIds), [myProjectIds]);
  // Mis ítems: los asignados a mí y, de mis proyectos, los que nadie tiene todavía (para que no se pierdan).
  const isMine = (i: BoardItem) => (myEmployeeId && i.designerId === myEmployeeId) || (!i.designerId && mine.has(i.projectId));
  // Sin «Mis ítems» (admin, o nada asignado) se ve todo, aunque el estado haya arrancado en «mine».
  const onlyMine = hasMine && scope === "mine";
  const inScope = onlyMine ? items.filter(isMine) : items;
  // Mis órdenes: las de mis proyectos o las que llevan ítems míos.
  const ordersInScope =
    onlyMine ? designOrders.filter((o) => mine.has(o.projectId) || o.itemIds.some((id) => allItems.find((i) => i.id === id)?.designerId === myEmployeeId)) : designOrders;
  const orderLate = (o: OrderSummary) => daysInStage({ stageSince: o.statusSince }) > ORDER_LATE_DAYS;
  const cards: Card[] = [
    ...toBlocks(inScope).map((b) => ({ projectId: b.projectId, projectName: b.items[0].projectName, stageSince: b.since, late: b.items.some((i) => isLate(i)) })),
    ...ordersInScope.map((o) => ({ projectId: o.projectId, projectName: o.projectName, stageSince: o.statusSince, late: orderLate(o) })),
  ];
  // Una pestaña por proyecto (los que tienen algo atrasado primero) para ver uno solo.
  const projects = projectsOf(cards);
  const [project, setProject] = React.useState<string>(ALL);
  const current = projects.some((p) => p.id === project) ? project : ALL;
  const shown = current === ALL ? inScope : inScope.filter((i) => i.projectId === current);
  const shownOrders = (current === ALL ? ordersInScope : ordersInScope.filter((o) => o.projectId === current)).sort(
    (a, b) =>
      (approver ? Number(b.status === "en_revision") - Number(a.status === "en_revision") : 0) ||
      Number(orderLate(b)) - Number(orderLate(a)) ||
      a.statusSince.localeCompare(b.statusSince),
  );
  const grouped = current === ALL && projects.length > 1;
  // Los ítems de cada columna juntos en bloques (lo que se trabaja y avanza junto): lo atrasado arriba.
  const blockLate = (b: Block<BoardItem>) => b.items.some((i) => isLate(i));
  const byStage = (s: ItemStage) =>
    toBlocks(shown.filter((i) => i.stage === s)).sort((a, b) => Number(blockLate(b)) - Number(blockLate(a)) || a.since.localeCompare(b.since));
  const count = (c: Column) => (c === "orders" ? `${shownOrders.length}` : `${byStage(c).length}`);
  const itemsIn = (c: ItemStage) => shown.filter((i) => i.stage === c).length;
  // El título de la tarjeta es siempre el área (o áreas) del bloque; los ítems van debajo, aunque sea uno solo.
  const blockTitle = (b: Block<BoardItem>) => b.areas.join(" · ") || td("no_area");

  // La próxima visita más cercana de los ítems con el área no lista.
  const nextVisit = (b: Block<BoardItem>) =>
    b.items
      .filter((i) => i.areaNotReady && i.nextVisit)
      .map((i) => i.nextVisit!)
      .sort()[0] ?? null;

  const blockCard = (b: Block<BoardItem>) => {
    const late = blockLate(b);
    const first = b.items[0];
    const step = STAGE_STEP[b.stage];
    const ready = step ? b.items.filter((i) => hasStepFile(i, step)).length : 0;
    // Las diseñadoras del bloque (las de sus ítems), con su foto.
    const owners = [
      ...new Map(
        b.items
          .map((i) => i.designers.find((d) => d.id === i.designerId))
          .filter((d): d is NonNullable<typeof d> => !!d)
          .map((d) => [d.id, d]),
      ).values(),
    ];
    const single = b.items.length === 1;
    return (
      <li key={b.key} className="flex flex-col gap-1.5 rounded-lg border border-l-[3px] border-border bg-card p-3 transition-colors hover:bg-muted/40" style={boardCardAccent(TONE_COLOR[STATUS[`item_${b.stage}`].tone])}>
        <button type="button" onClick={() => setBlockFor(b.key)} className="flex flex-col gap-0.5 text-left">
          <span className="flex items-start justify-between gap-2">
            <span className="text-sm font-medium text-foreground">{blockTitle(b)}</span>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              {single ? td("item_1") : td("items_n", { n: b.items.length })}
            </span>
          </span>
          {!grouped && current === ALL && <span className="truncate text-xs text-muted-foreground">{first.projectName}</span>}
        </button>
        {/* Los ítems del bloque (siempre, aunque sea uno): tocar uno abre su ficha. */}
        {/* Una fila por ítem (como las muestras en Taller): el nombre se lee de corrido; el balde dice que lleva pintura. */}
        {/* Cada ítem es una sub-tarjeta gris con flecha: se ve que se toca para abrir su ficha. */}
        <ul className="flex flex-col gap-1">
          {b.items.slice(0, ITEM_ROWS).map((i) => (
            <li key={i.id}>
              <button
                type="button"
                onClick={() => setOpenId(i.id)}
                className="flex w-full items-center gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-muted active:bg-muted"
              >
                <span className="min-w-0 flex-1 truncate">{i.name}</span>
                <ItemFeatureIcons item={i} td={td} />
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
          {b.items.length > ITEM_ROWS && (
            <li>
              <button type="button" onClick={() => setBlockFor(b.key)} className="py-0.5 text-xs text-muted-foreground hover:text-foreground">
                {td("items_more", { n: b.items.length - ITEM_ROWS })}
              </button>
            </li>
          )}
        </ul>
        {/* Cómo va el bloque (documentos del paso, esperando al cliente, área no lista): a la derecha, como el avance en Taller. */}
        {((step && ready > 0) || b.items.every((i) => i.waitingClient) || b.items.some((i) => i.areaNotReady)) && (
          <span className="flex flex-wrap items-center justify-end gap-x-2 text-xs text-muted-foreground">
            {step && ready > 0 && (
              <span className={`inline-flex items-center gap-1 ${ready === b.items.length ? "font-medium text-success" : ""}`}>
                <CircleCheck className="size-3.5" />
                {td("docs_count", { doc: td(`doc_short_${step}`), n: ready, total: b.items.length })}
              </span>
            )}
            {b.items.every((i) => i.waitingClient) && <span>{td("waiting_client")}</span>}
            {b.items.some((i) => i.areaNotReady) && (
              <span>
                {td("area_not_ready")}
                {nextVisit(b) ? ` · ${td("visit_on", { date: formatDateCompact(lang, nextVisit(b)!) })}` : ""}
              </span>
            )}
          </span>
        )}
        {/* Pie como en Taller: quién lo lleva (foto y nombre) y, a la derecha, desde cuándo o cuánto va atrasado. */}
        <div className="flex items-center gap-3 border-t border-border pt-2 text-xs text-muted-foreground">
          <Owners owners={owners} unassigned={td("unassigned")} />
          {late ? (
            <StatusBadge status="work_atrasado">{`${td("late")} · ${daysLabel(td, daysInStage({ stageSince: b.since }) - STAGE_LATE_DAYS)}`}</StatusBadge>
          ) : (
            <span className="flex shrink-0 items-center gap-1">
              <Clock className="size-3.5" />
              {daysInStage({ stageSince: b.since }) === 0 ? td("in_stage_today") : td("in_stage_since", { days: daysLabel(td, daysInStage({ stageSince: b.since })) })}
            </span>
          )}
        </div>
      </li>
    );
  };

  const orderCard = (o: OrderSummary) => {
    const late = orderLate(o);
    return (
      <li key={o.id}>
        <button type="button" onClick={() => setOrderId(o.id)} className="flex w-full flex-col gap-2 rounded-lg border border-l-[3px] border-border bg-card p-3 text-left transition-colors hover:bg-muted/40" style={boardCardAccent(TONE_COLOR[STATUS[`order_${o.status}`].tone])}>
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">
                {to("title", { n: o.number })}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground tabular-nums">{o.code}</span>
              </span>
              {current === ALL && <span className="block truncate text-xs text-muted-foreground">{o.projectName}</span>}
            </span>
            <OrderStatusBadge status={o.status} to={to} />
          </span>
          <OrderCardBody order={o} to={to} />
          {/* Pie como en Taller: las diseñadoras del proyecto y desde cuándo está en su etapa (o cuánto va atrasada). */}
          <span className="flex items-center gap-3 border-t border-border pt-2 text-xs text-muted-foreground">
            {/* Las diseñadoras del proyecto, con su foto (de las opciones del proyecto en el tablero). */}
            <Owners
              owners={(allItems.find((i) => i.projectId === o.projectId)?.designers ?? []).filter((d) => o.designers.includes(d.name))}
              fallbackNames={o.designers}
              unassigned={td("unassigned")}
            />
            {late ? (
              <StatusBadge status="work_atrasado">{`${td("late")} · ${daysLabel(td, daysInStage({ stageSince: o.statusSince }) - ORDER_LATE_DAYS)}`}</StatusBadge>
            ) : (
              <span className="flex shrink-0 items-center gap-1">
                <Clock className="size-3.5" />
                {daysInStage({ stageSince: o.statusSince }) === 0 ? td("in_stage_today") : td("in_stage_since", { days: daysLabel(td, daysInStage({ stageSince: o.statusSince })) })}
              </span>
            )}
          </span>
        </button>
      </li>
    );
  };

  // En la computadora cada etapa es una columna como en Ventas (BoardColumn); en teléfono y tableta, solo su contenido.
  const frame = (s: Column, inBoard: boolean, count: number, body: React.ReactNode, extra?: React.ReactNode) =>
    inBoard ? (
      <BoardColumn
        key={s}
        icon={s === "orders" ? Factory : STATUS[`item_${s}`].icon}
        color={s === "orders" ? TONE_COLOR.info : TONE_COLOR[STATUS[`item_${s}`].tone]}
        title={s === "orders" ? to("column") : stageLabel(td, s)}
        count={count}
        extra={extra}
      >
        {body}
      </BoardColumn>
    ) : (
      <div key={s} className="flex min-w-0 flex-col gap-2">
        {body}
      </div>
    );

  const col = (s: Column, inBoard = false) => {
    if (s === "orders")
      return frame(
        s,
        inBoard,
        shownOrders.length,
        shownOrders.length === 0 ? (inBoard ? <BoardColumnEmpty>—</BoardColumnEmpty> : <EmptyState className="py-6">—</EmptyState>) : <ul className="flex flex-col gap-2">{shownOrders.map(orderCard)}</ul>,
      );
    const list = byStage(s);
    return frame(
      s,
      inBoard,
      list.length,
      <>
        {list.length === 0 ? (
          inBoard ? <BoardColumnEmpty>—</BoardColumnEmpty> : <EmptyState className="py-6">—</EmptyState>
        ) : grouped ? (
          // Todos los proyectos: dentro de la columna, un grupo por proyecto (el que tiene algo atrasado, arriba).
          projectsOf(list.map((b) => ({ projectId: b.projectId, projectName: b.items[0].projectName, stageSince: b.since, late: blockLate(b) }))).map((p) => (
            <div key={p.id} className="flex flex-col gap-1.5">
              <ListGroupHeader title={p.name} count={p.count} />
              <ul className="flex flex-col gap-2">{list.filter((b) => b.projectId === p.id).map(blockCard)}</ul>
            </div>
          ))
        ) : (
          <ul className="flex flex-col gap-2">{list.map(blockCard)}</ul>
        )}
      </>,
      // Cada tarjeta junta varios ítems: a la derecha, cuántos ítems hay en la etapa.
      itemsIn(s) > list.length && <span className="text-xs tabular-nums text-muted-foreground">{td("items_n", { n: itemsIn(s) })}</span>,
    );
  };

  const open = items.find((i) => i.id === openId) ?? null;

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title={td("title")}
        subtitle={td("subtitle")}
        action={
          <Button asChild variant="outline">
            <Link href="/diseno/reservas">
              <ICON.materials className="size-4" />
              {t(lang, strings.reservas.button)}
            </Link>
          </Button>
        }
      />
      {hasMine && (
        <SegmentedFilter
          fill
          // En la computadora mide lo que sus opciones (si no, la columna de la página lo estira a todo el ancho).
          className="sm:self-start"
          value={scope}
          onChange={(v) => {
            setScope(v);
            saveScope(v);
          }}
          options={[
            { value: "mine" as const, label: td("scope_mine"), icon: UserCheck },
            { value: "all" as const, label: td("scope_all"), icon: ICON.all },
          ]}
        />
      )}
      {shown.length === 0 && shownOrders.length === 0 ? (
        <EmptyState size="page" icon={Palette}>
          {onlyMine ? td("board_empty_mine") : td("board_empty")}
        </EmptyState>
      ) : (
        <>
          {projects.length > 1 && (
            <SubTabs
              value={current}
              onChange={setProject}
              tabs={[
                { value: ALL, label: td("all_projects_tab"), badge: <Count n={cards.length} /> },
                ...projects.map((p) => ({
                  value: p.id,
                  label: <span className={p.late ? "text-destructive" : undefined}>{p.name}</span>,
                  badge: <Count n={p.count} />,
                })),
              ]}
            />
          )}
          <div className="flex flex-col gap-3 lg:hidden">
            {/* Cuatro etapas no caben en una línea del teléfono sin cortarse: dos por fila, todas completas y con su ícono. */}
            {/* Una sola fila, sin abreviar: si no cabe, se desliza de lado (decisión de Carlos, 3 dic). */}
            <SegmentedFilter
              value={column}
              onChange={setColumn}
              options={COLUMNS.map((c) =>
                c === "orders"
                  ? { value: c, label: `${to("column")} (${count(c)})`, icon: Factory }
                  : { value: c, label: `${stageLabel(td, c)} (${count(c)})`, icon: STATUS[`item_${c}`].icon, iconClass: TONE_TEXT[STATUS[`item_${c}`].tone] },
              )}
            />
            {col(column)}
          </div>
          <div className="hidden gap-3 lg:grid lg:grid-cols-4">{COLUMNS.map((c) => col(c, true))}</div>
        </>
      )}
      {(() => {
        const b = blockFor ? toBlocks(items).find((x) => x.key === blockFor) : undefined;
        return (
          <BlockDialog
            items={b?.items ?? null}
            title={b ? blockTitle(b) : ""}
            projectName={b?.items[0].projectName ?? ""}
            onOpenItem={(id) => {
              setBlockFor(null);
              setOpenId(id);
            }}
            onOpenOrder={(id) => {
              setBlockFor(null);
              setOrderId(id);
            }}
            onClose={() => setBlockFor(null)}
          />
        );
      })()}
      <OrderDialog orderId={orderId} onClose={() => setOrderId(null)} />
      <ItemDialog
        onOpenOrder={(id) => {
          setOpenId(null);
          setOrderId(id);
        }}
        item={open}
        orders={allOrders} siblings={open ? allItems.filter((i) => i.projectId === open.projectId) : []} designers={open?.designers ?? []} projectHref={open ? projectPath(open.projectId, "diseno") : undefined} projectName={open?.projectName} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** Quién lleva la tarjeta (pie): fotos encimadas y nombres; sin nadie, un círculo punteado con una persona vacía. */
function Owners({ owners, fallbackNames = [], unassigned }: { owners: DesignerOption[]; fallbackNames?: string[]; unassigned: string }) {
  const names = owners.length ? owners.map((o) => o.name) : fallbackNames;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      {owners.length === 0 ? (
        names.length === 0 ? (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-border">
            <UserRound className="size-3.5" />
          </span>
        ) : (
          <PersonAvatar name={names[0]} />
        )
      ) : (
        <span className="flex shrink-0 -space-x-2">
          {owners.slice(0, 3).map((o) => (
            <PersonAvatar key={o.id} name={o.name} photoUrl={o.photoPath ? photoUrl("employee-photos", o.photoPath, THUMB_WIDTH) : null} />
          ))}
        </span>
      )}
      <span className="truncate">{names.length ? names.join(", ") : unassigned}</span>
    </span>
  );
}
