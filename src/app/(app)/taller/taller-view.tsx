"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, Factory, Palette, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ADD_BUTTON_CLASS, AddLabel, EmptyState, PAGE_CLASS, PageHeader, ShowToggle } from "@/components/shared/page-header";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { STATUS, TONE_COLOR, TONE_TEXT } from "@/lib/ui/status";
import { BoardColumn, BoardColumnEmpty } from "@/components/shared/board-column";
import { ListGroupHeader } from "@/components/shared/list-group-header";
import { ActiveFilterChips, FilterBlock, FiltersButton } from "@/components/shared/filters-button";
import { ICON } from "@/lib/ui/concepts";
import { cn } from "@/lib/utils";
import { WORK_KIND, WORK_KINDS } from "@/lib/ui/work-kinds";
import { canActOnWorkOrder, type TallerData, type WorkOrder, type WorkOrderKind, type WorkOrderStatus } from "@/types/taller";
import { WorkOrderCard, statusLabel, useTt } from "./shared";
import { WorkOrderDialog } from "./work-order-dialog";
import { TallerTabs } from "./taller-tabs";
import { WorkOrderDetail } from "./work-order-detail";
import { SampleRequestDialog } from "./sample-request-dialog";
import { getTallerFingerprintAction } from "./actions";


const COLUMNS: WorkOrderStatus[] = ["por_hacer", "en_proceso", "listo"];
/** Cada cuánto se refresca sola mientras la pantalla está a la vista (el operario la deja abierta junto a la máquina). */
const REFRESH_MS = 3 * 60 * 1000;
/** Aunque los trabajos no cambien, se rearma entera cada tanto (personas, proyectos, pintores). */
const FULL_REFRESH_MS = 30 * 60 * 1000;

/**
 * Taller → Trabajos: la cola de trabajos por categoría (Muestras, CNC…). Quien ve todas filtra por categoría arriba;
 * quien está limitado a una (un pintor, el operario de CNC) solo ve esa (la base no le da lo demás) y solo mueve lo
 * que tiene asignado. Tablero por estado; en el teléfono, una columna a la vez.
 */
export function TallerView({ data, initialOpenId, fingerprint }: { data: TallerData; initialOpenId?: string | null; fingerprint: string }) {
  const { tt } = useTt();
  const router = useRouter();
  const [typeFilter, setTypeFilter] = React.useState<"all" | WorkOrderKind>("all");
  const [personFilter, setPersonFilter] = React.useState("all");
  const [projectFilter, setProjectFilter] = React.useState("all");
  const [showCancelled, setShowCancelled] = React.useState(false);
  // Las categorías que puede ver y pedir (limitado: solo la suya).
  const kinds = data.myKinds ?? WORK_KINDS;
  const me = { userId: data.meUserId, employeeId: data.meEmployeeId, contractorId: data.meContractorId, kinds: data.myKinds, isAdmin: data.isAdmin };
  const [mobileColumn, setMobileColumn] = React.useState<WorkOrderStatus>("por_hacer");
  const [openId, setOpenId] = React.useState<string | null>(initialOpenId ?? null);
  const [editing, setEditing] = React.useState<WorkOrder | null>(null);
  const [adding, setAdding] = React.useState<WorkOrderKind | null>(null);
  // Quien está limitado a una categoría (pintores, CNC) ve en el teléfono una sola lista: lo suyo en proceso arriba,
  // lo suyo por hacer debajo; lo terminado y lo de sus compañeros, a un toque.
  const simple = data.myKinds !== null;
  const [showDone, setShowDone] = React.useState(false);
  const [showOthers, setShowOthers] = React.useState(false);


  // Se refresca sola mientras está a la vista, y al volver a la pestaña. Primero pregunta la huella del tablero (una
  // consulta) y solo se rearma entera (menú, avisos, personas, proyectos, trabajos: ~11 consultas) si cambió algo, o
  // cada FULL_REFRESH_MS por si cambió lo demás (personas, proyectos).
  const current = React.useRef({ fingerprint, at: 0 });
  React.useEffect(() => {
    current.current = { fingerprint, at: Date.now() };
  }, [fingerprint]);
  React.useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (document.visibilityState !== "visible" || busy) return;
      busy = true;
      try {
        if (Date.now() - current.current.at >= FULL_REFRESH_MS) {
          current.current.at = Date.now();
          return router.refresh();
        }
        const res = await getTallerFingerprintAction();
        if (res.ok && res.data !== current.current.fingerprint) router.refresh();
      } finally {
        busy = false;
      }
    };
    const id = window.setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router]);

  const peopleById = React.useMemo(() => new Map(data.people.map((p) => [p.employeeId, p])), [data.people]);
  const paintersById = React.useMemo(() => new Map(data.painters.map((p) => [p.contractorId, p])), [data.painters]);


  const filtered = data.orders.filter((o) => {
    if (typeFilter !== "all" && o.kind !== typeFilter) return false;
    if (personFilter !== "all" && `e:${o.assigneeId}` !== personFilter && `c:${o.assigneeContractorId}` !== personFilter) return false;
    if (projectFilter === "internal" ? o.projectId !== null : projectFilter !== "all" && o.projectId !== projectFilter) return false;
    return true;
  });
  const byStatus = (s: WorkOrderStatus) => filtered.filter((o) => o.status === s);
  const cancelled = byStatus("cancelado");

  const assigneeOptions = [
    ...data.people.filter((p) => data.orders.some((o) => o.assigneeId === p.employeeId)).map((p) => ({ value: `e:${p.employeeId}`, label: p.name })),
    ...data.painters.filter((p) => data.orders.some((o) => o.assigneeContractorId === p.contractorId)).map((p) => ({ value: `c:${p.contractorId}`, label: p.name })),
  ];
  const projectOptions = data.projects.filter((p) => data.orders.some((o) => o.projectId === p.id));
  const openOrder = data.orders.find((o) => o.id === openId) ?? data.extraOrders.find((o) => o.id === openId) ?? null;

  const card = (o: WorkOrder) => (
    <WorkOrderCard
      key={o.id}
      order={o}
      person={o.assigneeId ? peopleById.get(o.assigneeId) : undefined}
      painter={o.assigneeContractorId ? paintersById.get(o.assigneeContractorId) : undefined}
      tt={tt}
      onOpen={() => setOpenId(o.id)}
    />
  );

  const column = (s: WorkOrderStatus, inBoard: boolean) => {
    const list = s === "listo" && showCancelled ? [...byStatus("listo"), ...cancelled] : byStatus(s);
    const cards = list.length === 0 ? null : list.map(card);
    // Teléfono y tableta: la etapa ya está elegida arriba, solo van las tarjetas. Computadora: columna como en Ventas.
    if (!inBoard) return <div className="flex flex-col gap-2">{cards ?? <EmptyState>{tt("empty_column")}</EmptyState>}</div>;
    const { icon, tone } = STATUS[`work_${s}`];
    return (
      <BoardColumn key={s} icon={icon} color={TONE_COLOR[tone]} title={statusLabel(tt, s)} count={byStatus(s).length}>
        {cards ?? <BoardColumnEmpty>{tt("empty_column")}</BoardColumnEmpty>}
      </BoardColumn>
    );
  };

  const isMine = (o: WorkOrder) =>
    o.requestedBy === data.meUserId ||
    (!!data.meEmployeeId && o.assigneeId === data.meEmployeeId) ||
    (!!data.meContractorId && o.assigneeContractorId === data.meContractorId);
  const mine = filtered.filter(isMine);
  const others = filtered.filter((o) => !isMine(o) && o.status !== "cancelado" && o.status !== "listo");
  const group = (list: WorkOrder[], s: WorkOrderStatus) => {
    const items = list.filter((o) => o.status === s);
    if (items.length === 0) return null;
    return (
      <section key={s} className="flex flex-col gap-2">
        <ListGroupHeader title={statusLabel(tt, s)} count={items.length} icon={STATUS[`work_${s}`].icon} />
        {items.map(card)}
      </section>
    );
  };
  const minePending = mine.filter((o) => o.status === "por_hacer" || o.status === "en_proceso").length;
  const mineDone = mine.filter((o) => o.status === "listo").length;
  const simpleList = (
    <div className="flex flex-col gap-5 lg:hidden">
      {minePending === 0 && <EmptyState>{tt("my_nothing_pending")}</EmptyState>}
      {group(mine, "en_proceso")}
      {group(mine, "por_hacer")}
      {mineDone > 0 && <ShowToggle checked={showDone} onChange={setShowDone} label={`${tt("show_done")} (${mineDone})`} />}
      {showDone && group(mine, "listo")}
      {others.length > 0 && <ShowToggle checked={showOthers} onChange={setShowOthers} label={`${tt("show_colleagues")} (${others.length})`} />}
      {showOthers && (
        <>
          {group(others, "en_proceso")}
          {group(others, "por_hacer")}
        </>
      )}
    </div>
  );

  // En el teléfono las etapas se eligen arriba de la lista; «Filtros» va en esa misma fila (a la derecha). Quien ve
  // su lista simple (pintores, CNC) no tiene esa fila: su «Filtros» queda arriba, a la derecha.
  const stageRow = data.orders.length > 0 && filtered.length > 0 && !simple;
  const filtersButton = (
    <FiltersButton
      active={(personFilter !== "all" ? 1 : 0) + (projectFilter !== "all" ? 1 : 0) + (showCancelled ? 1 : 0)}
      label={tt("filters")}
      clearLabel={tt("clear_filters")}
      onClear={() => {
        setPersonFilter("all");
        setProjectFilter("all");
        setShowCancelled(false);
      }}
    >
      <FilterBlock label={tt("f_assignee")}>
        <Select value={personFilter} onValueChange={setPersonFilter}>
          <SelectTrigger className="h-9 w-full [&_[data-slot=select-value]]:flex-1">
            <ICON.owner className="size-3.5 shrink-0 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tt("all_people")}</SelectItem>
            {assigneeOptions.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBlock>
      <FilterBlock label={tt("f_project")}>
        <Select value={projectFilter} onValueChange={setProjectFilter}>
          <SelectTrigger className="h-9 w-full [&_[data-slot=select-value]]:flex-1">
            <ICON.project className="size-3.5 shrink-0 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tt("all_projects")}</SelectItem>
            <SelectItem value="internal">{tt("internal")}</SelectItem>
            {projectOptions.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBlock>
      {cancelled.length > 0 && <ShowToggle checked={showCancelled} onChange={setShowCancelled} label={`${tt("show_cancelled")} (${cancelled.length})`} />}
    </FiltersButton>
  );

  return (
    <div className={PAGE_CLASS}>
      <TallerTabs current="trabajos" tabs={data.tabs} placement="top" />
      <PageHeader
        title={tt("title")}
        subtitle={tt("subtitle")}
        action={
          <div className="flex flex-wrap gap-2">
          {/* El historial de colores es una consulta de las muestras (no un área): solo para quien ve muestras. */}
          {kinds.includes("muestra") && (
            <Button asChild variant="outline">
              <Link href="/taller/colores">
                <Palette className="size-4" />
                {/* En el teléfono, corto: así cabe junto a «Nuevo trabajo». */}
                <span className="sm:hidden">{tt("tab_colores")}</span>
                <span className="hidden sm:inline">{tt("colors_button")}</span>
              </Link>
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className={ADD_BUTTON_CLASS}>
                <Plus className="size-4" />
                <AddLabel>{tt("new")}</AddLabel>
                <ChevronDown className="size-3.5 opacity-70 max-sm:hidden" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {kinds.includes("cnc") && (
                <DropdownMenuItem onSelect={() => setAdding("cnc")}>
                  <WORK_KIND.cnc.icon className={`size-4 ${WORK_KIND.cnc.iconClass}`} />
                  {tt("new_cnc")}
                </DropdownMenuItem>
              )}
              {kinds.includes("muestra") && (
                <DropdownMenuItem onSelect={() => setAdding("muestra")}>
                  <WORK_KIND.muestra.icon className={`size-4 ${WORK_KIND.muestra.iconClass}`} />
                  {tt("new_muestra")}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          </div>
        }
      />
      <TallerTabs current="trabajos" tabs={data.tabs} placement="page" />

      {/* Categoría a la vista (quien ve más de una). «Filtros» (responsable, proyecto, cancelados), como en Inspecciones:
          en el teléfono va en la fila de las etapas; en la computadora, aquí. */}
      <div className={cn("flex items-center gap-2", kinds.length <= 1 && stageRow && "hidden lg:flex")}>
        {kinds.length > 1 && (
          <SegmentedFilter
            fill
            className="min-w-0 sm:w-auto"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: "all" as const, label: tt("type_all") },
              ...kinds.map((k) => ({ value: k, label: tt(`kind_${k}`), icon: WORK_KIND[k].icon, iconClass: WORK_KIND[k].iconClass })),
            ]}
          />
        )}
        <div className={cn("ml-auto", stageRow && "hidden lg:block")}>{filtersButton}</div>
      </div>
      <ActiveFilterChips
        chips={[
          ...(personFilter !== "all" ? [{ key: "person", label: assigneeOptions.find((p) => p.value === personFilter)?.label ?? tt("f_assignee"), onClear: () => setPersonFilter("all") }] : []),
          ...(projectFilter !== "all"
            ? [{ key: "project", label: projectFilter === "internal" ? tt("internal") : (projectOptions.find((p) => p.id === projectFilter)?.name ?? tt("f_project")), onClear: () => setProjectFilter("all") }]
            : []),
          ...(showCancelled ? [{ key: "cancelled", label: tt("show_cancelled"), onClear: () => setShowCancelled(false) }] : []),
        ]}
      />

      {data.orders.length === 0 ? (
        <EmptyState size="page">
          <Factory className="size-6" />
          <p>{tt("empty")}</p>
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState size="page">{tt("no_results")}</EmptyState>
      ) : (
        <>
          {/* Teléfono: una columna a la vez (o, para pintores y CNC, su lista). */}
          {simple ? simpleList : (
          <div className="flex flex-col gap-3 lg:hidden">
            <div className="flex items-center gap-2">
              <SegmentedFilter
                fill
                compact
                className="min-w-0 flex-1 sm:w-auto sm:flex-none"
                value={mobileColumn}
                onChange={setMobileColumn}
                options={COLUMNS.map((s) => ({
                  value: s,
                  label: `${statusLabel(tt, s)} (${byStatus(s).length})`,
                  icon: STATUS[`work_${s}`].icon,
                  iconClass: TONE_TEXT[STATUS[`work_${s}`].tone],
                }))}
              />
              <div className="ml-auto shrink-0">{filtersButton}</div>
            </div>
            {column(mobileColumn, false)}
          </div>
          )}
          {/* Computadora: el tablero completo. */}
          <div className="hidden gap-3 lg:grid lg:grid-cols-3">{COLUMNS.map((s) => column(s, true))}</div>
        </>
      )}

      <WorkOrderDetail
        meUserId={data.meUserId}
        isAdmin={data.isAdmin}
        canAct={openOrder ? canActOnWorkOrder(openOrder, me) : false}
        order={openOrder}
        people={data.people}
        painters={data.painters}
        veneers={data.veneers}
        onClose={() => setOpenId(null)}
        onEdit={(o) => {
          setOpenId(null);
          setEditing(o);
        }}
      />
      <WorkOrderDialog
        open={adding === "cnc" || (editing !== null && editing.kind === "cnc")}
        onOpenChange={(o) => {
          if (!o) {
            setAdding(null);
            setEditing(null);
          }
        }}
        order={editing?.kind === "cnc" ? editing : null}
        people={data.people}
        projects={data.projects}
        onSaved={(id) => setOpenId(id)}
      />
      <SampleRequestDialog
        open={adding === "muestra" || (editing !== null && editing.kind === "muestra")}
        onOpenChange={(o) => {
          if (!o) {
            setAdding(null);
            setEditing(null);
          }
        }}
        order={editing?.kind === "muestra" ? editing : null}
        painters={data.painters}
        veneers={data.veneers}
        projects={data.projects}
        canConfigure={data.isAdmin}
        canRemoveSamples={editing ? data.isAdmin || editing.requestedBy === data.meUserId : true}
        onSaved={(id) => setOpenId(id)}
      />
    </div>
  );
}
