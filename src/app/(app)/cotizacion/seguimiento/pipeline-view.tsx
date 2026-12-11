"use client";

import * as React from "react";
import toast from "react-hot-toast";
import Link from "next/link";
import { CalendarClock, Columns3, List, CheckCircle2, FileText, FolderOpen, Inbox, Percent, Plus, Send } from "lucide-react";

import { STAGES, type Client, type LostReason, type Opportunity, type SalesPerson, type SalesRequest, type Stage } from "@/types/ventas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { KpiCard } from "@/components/shared/kpi-card";
import { RowMenu } from "@/components/shared/row-menu";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import { DueDate, OverdueBadge } from "@/components/shared/due-date";
import { ListToolbar, SearchInput } from "@/components/shared/search-input";
import { ADD_BUTTON_CLASS, AddLabel, EmptyState, PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { formatDateCompact } from "@/lib/planilla/format";
import { formatMoney } from "@/lib/cotizador/pricing";
import { matchesSearch, normalizeSearchText } from "@/lib/search";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { BOARD_CARD_DONE, BoardColumn, BoardColumnEmpty, boardCardAccent } from "@/components/shared/board-column";
import { whatsappUrl } from "@/lib/almacen/inventory";
import { daysSince, opportunityAlert, opportunityContact, opportunityAmount, opportunityPeople, opportunitySubtitle, opportunityTitle, salesStats, sortForBoard, visibleOnBoard } from "@/lib/ventas/opportunities";
import { cn } from "@/lib/utils";
import { setOpportunityStageAction } from "../ventas-actions";
import { CotizacionTabs, STAGE_ICON_CLASS, STAGE_META, StageBadge, useTv } from "../ventas-common";
import type { DesignerCandidate } from "@/types/designers";
import { OpportunityDialog, type OpportunityPrefill, type SalesProject } from "./opportunity-dialog";
import { RequestsInbox } from "./requests-inbox";
import { ApproveDialog, LostDialog } from "./stage-dialogs";

type View = "board" | "list";

/** Botón cuadrado de la tarjeta (como en Programación). */
const squareBtn = "flex size-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&_svg]:size-3.5";
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
/** Color estable por persona (paleta del tema). */
const personColor = (name: string) => {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `var(--project-${(h % 8) + 1})`;
};
const EMPTY_MOVED: ReadonlyMap<string, Stage> = new Map();

/**
 * Cotización → Seguimiento: lo que entra para cotizar, por etapa (Por
 * cotizar → Cotizando → Enviada → Aprobada / Perdida). Arriba los números
 * del mes; en el tablero, primero lo que pide atención (entrega vencida o
 * enviada sin respuesta). Mover a Perdida pide el motivo; a Aprobada crea
 * (o enlaza) el proyecto.
 */
export function PipelineView({
  opportunities,
  clients,
  people,
  projects,
  designerCandidates,
  openId,
  requests = [],
  openRequests = false,
  driveEnabled,
  currentUserId,
}: {
  /** Solicitudes de cotización que llegaron por correo, por revisar. */
  requests?: SalesRequest[];
  /** Abrir la bandeja al entrar (desde el aviso). */
  openRequests?: boolean;
  opportunities: Opportunity[];
  clients: Client[];
  people: SalesPerson[];
  projects: SalesProject[];
  designerCandidates: DesignerCandidate[];
  openId: string | null;
  driveEnabled: boolean;
  currentUserId: string;
}) {
  const { tv } = useTv();
  const today = todayInPanama();
  const [query, setQuery] = React.useState("");
  const [owner, setOwner] = React.useState("all");
  const [view, setView] = React.useState<View>("board");
  const [mobileStage, setMobileStage] = React.useState<Stage>("por_cotizar");
  const [editing, setEditing] = React.useState<Opportunity | "new" | null>(() => opportunities.find((o) => o.id === openId) ?? null);
  const [losing, setLosing] = React.useState<Opportunity | null>(null);
  const [inboxOpen, setInboxOpen] = React.useState(openRequests && requests.length > 0);
  // «Formalizar» una solicitud: la oportunidad nueva ya llenada con lo que trae el correo.
  const [prefill, setPrefill] = React.useState<OpportunityPrefill | null>(null);
  const [approving, setApproving] = React.useState<Opportunity | null>(null);
  // Arrastrar entre columnas (computadora): la que se arrastra, la columna encima y lo movido mientras llega del servidor.
  const dragRef = React.useRef<Opportunity | null>(null);
  const [dragging, setDragging] = React.useState<string | null>(null);
  const [overStage, setOverStage] = React.useState<Stage | null>(null);
  // Lo provisional vale solo para los datos con que se movió: al llegar los nuevos del servidor, se descarta.
  const [movedState, setMovedState] = React.useState<{ base: Opportunity[]; map: ReadonlyMap<string, Stage> }>({ base: opportunities, map: new Map() });
  const moved = movedState.base === opportunities ? movedState.map : EMPTY_MOVED;
  const setMoved = (fn: (m: ReadonlyMap<string, Stage>) => ReadonlyMap<string, Stage>) =>
    setMovedState((st) => ({ base: opportunities, map: fn(st.base === opportunities ? st.map : EMPTY_MOVED) }));

  const clientById = React.useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  // La ficha abierta se refresca con los datos nuevos del servidor.
  const editingNow = editing && editing !== "new" ? (opportunities.find((o) => o.id === editing.id) ?? editing) : editing;

  const filtered = React.useMemo(() => {
    const q = normalizeSearchText(query);
    return opportunities
      .filter((o) => owner === "all" || o.ownerId === owner)
      .filter((o) => !q || matchesSearch(`${o.title} ${opportunityPeople(o, clientById)} ${o.building ?? ""} ${o.unit ?? ""} ${o.location ?? ""} ${o.ownerName ?? ""}`, q));
  }, [opportunities, owner, query, clientById]);

  const monthStart = `${today.slice(0, 7)}-01`;
  // Sin useMemo: el compilador de React ya los memoriza.
  const stats = salesStats(opportunities, monthStart, today);
  const byStage = (() => {
    const map = new Map<Stage, Opportunity[]>(STAGES.map((s) => [s, []]));
    for (const raw of filtered) {
      const o = moved.has(raw.id) ? { ...raw, stage: moved.get(raw.id)! } : raw;
      if (visibleOnBoard(o, today)) map.get(o.stage)!.push(o);
    }
    for (const s of STAGES) map.set(s, sortForBoard(map.get(s)!, today));
    return map;
  })();

  async function move(o: Opportunity, stage: Stage, lostReason: LostReason | null = null, lostNote: string | null = null) {
    if (stage === "perdida" && !lostReason) return setLosing(o);
    if (stage === "aprobada") return setApproving(o);
    setMoved((m) => new Map(m).set(o.id, stage));
    const res = await setOpportunityStageAction(o.id, stage, lostReason, lostNote);
    if (!res.ok) {
      setMoved((m) => {
        const n = new Map(m);
        n.delete(o.id);
        return n;
      });
      return void toast.error(res.error);
    }
    toast.success(tv("moved", { s: tv(`stage_${stage}`) }));
  }

  const card = (o: Opportunity, draggable = false) => (
    <OppCard
      key={o.id}
      o={o}
      clients={clientById}
      today={today}
      onOpen={() => setEditing(o)}
      onMove={(s) => void move(o, s)}
      drag={
        draggable
          ? {
              active: dragging === o.id,
              onStart: () => {
                dragRef.current = o;
                setDragging(o.id);
              },
              onEnd: () => {
                dragRef.current = null;
                setDragging(null);
                setOverStage(null);
              },
            }
          : undefined
      }
    />
  );

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title={tv("seg_title")}
        subtitle={tv("seg_subtitle")}
        action={
          <Button className={ADD_BUTTON_CLASS} size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-3.5" />
            <AddLabel>{tv("new_opportunity_long")}</AddLabel>
          </Button>
        }
      />
      <CotizacionTabs value="seguimiento" />

      {requests.length > 0 && (
        <button
          type="button"
          onClick={() => setInboxOpen(true)}
          className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-primary/10"
        >
          <span className="flex items-center gap-2 font-medium text-foreground">
            <Inbox className="size-4 text-primary" />
            {requests.length === 1 ? tv("req_banner_one") : tv("req_banner", { n: requests.length })}
          </span>
          <span className="shrink-0 font-medium text-primary">{tv("req_review")} →</span>
        </button>
      )}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <KpiCard icon={Inbox} label={tv("kpi_received")} value={stats.received} sublabel={tv("kpi_period")} />
        <KpiCard icon={Send} tone="primary" label={tv("kpi_sent")} value={stats.sent} sublabel={tv("kpi_quoted_of", { t: formatMoney(stats.quotedAmount) })} />
        <KpiCard icon={CheckCircle2} tone="positive" label={tv("kpi_approved")} value={stats.approved} sublabel={formatMoney(stats.approvedAmount)} />
        <KpiCard
          icon={Percent}
          tone="warning"
          label={tv("kpi_close_rate")}
          value={stats.closeRate == null ? "—" : `${Math.round(stats.closeRate * 100)}%`}
          sublabel={`${tv("kpi_close_hint")} · ${stats.lost} ${tv("kpi_lost").toLowerCase()}`}
        />
      </div>

      <ListToolbar>
        <SearchInput value={query} onChange={setQuery} placeholder={tv("search_ph")} className="w-full flex-[1_1_220px] sm:max-w-sm" />
        {people.length > 1 && (
          <Select value={owner} onValueChange={setOwner}>
            <SelectTrigger className="h-9 w-auto min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tv("filter_all_owners")}</SelectItem>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <SegmentedFilter
          className="ml-auto"
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: tv("view_board"), icon: Columns3 },
            { value: "list", label: tv("view_list"), icon: List },
          ]}
        />
      </ListToolbar>

      {opportunities.length === 0 ? (
        <EmptyState>
          {tv("empty")}
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-3.5" />
            {tv("new_opportunity_long")}
          </Button>
        </EmptyState>
      ) : view === "board" ? (
        <>
          {/* Celular y tableta: una etapa a la vez. */}
          <div className="flex flex-col gap-2 lg:hidden">
            <SegmentedFilter
              fill
              value={mobileStage}
              onChange={setMobileStage}
              options={STAGES.map((s) => ({ value: s, label: `${tv(`stage_${s}`)} (${byStage.get(s)!.length})`, icon: STAGE_META[s].icon, iconClass: STAGE_ICON_CLASS[s] }))}
            />
            {byStage.get(mobileStage)!.length === 0 ? <EmptyState>{tv("empty_stage")}</EmptyState> : byStage.get(mobileStage)!.map((o) => card(o))}
          </div>

          {/* Computadora: las cinco columnas. */}
          <div className="hidden gap-3 lg:grid lg:grid-cols-5">
            {STAGES.map((s) => {
              const list = byStage.get(s)!;
              const total = list.reduce((sum, o) => sum + (opportunityAmount(o) ?? 0), 0);
              return (
                <BoardColumn
                  key={s}
                  icon={STAGE_META[s].icon}
                  color={STAGE_META[s].color}
                  title={tv(`stage_${s}`)}
                  count={list.length}
                  extra={total > 0 && <span className="text-xs tabular-nums text-muted-foreground">{formatMoney(total)}</span>}
                  onDragOver={(e) => {
                    const o = dragRef.current;
                    if (!o || o.stage === s) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setOverStage(s);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverStage((x) => (x === s ? null : x));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const o = dragRef.current;
                    dragRef.current = null;
                    setDragging(null);
                    setOverStage(null);
                    if (o && o.stage !== s) void move(o, s);
                  }}
                  className={cn(dragging && "outline-2 outline-dashed outline-border", overStage === s && "bg-primary/10 outline-primary/50")}
                >
                  {list.length === 0 ? <BoardColumnEmpty>{dragging ? tv("drop_here") : tv("empty_stage")}</BoardColumnEmpty> : list.map((o) => card(o, true))}
                </BoardColumn>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">{tv("closed_hidden")}</p>
        </>
      ) : (
        <OppList list={filtered} clients={clientById} today={today} onOpen={setEditing} />
      )}

      <OpportunityDialog
        opportunity={editingNow}
        clients={clients}
        people={people}
        driveEnabled={driveEnabled}
        currentUserId={people.some((p) => p.id === currentUserId) ? currentUserId : null}
        prefill={editing === "new" ? prefill : null}
        onClose={() => {
          setEditing(null);
          setPrefill(null);
        }}
        onApprove={(o) => {
          setEditing(null);
          setApproving(o);
        }}
      />
      <RequestsInbox
        open={inboxOpen}
        requests={requests}
        clients={clientById}
        onClose={() => setInboxOpen(false)}
        onFormalize={(r) => {
          const matched = r.matchedClientId ? clientById.get(r.matchedClientId) : undefined;
          const notes = [
            `${tv("req_note_from_mail")}${r.receivedAt ? ` · ${r.receivedAt.slice(0, 10)}` : ""}`,
            r.summary,
            [r.fromName, r.fromEmail, r.phone].filter(Boolean).join(" · "),
            r.firm,
            r.attachments ? `📎 ${r.attachments}` : null,
            r.gmailLink,
          ]
            .filter(Boolean)
            .join("\n");
          setPrefill({
            requestId: r.id,
            form: {
              location: r.location ?? "",
              building: r.building ?? "",
              unit: r.unit ?? "",
              notes,
              ...(r.receivedAt ? { receivedOn: r.receivedAt.slice(0, 10) } : {}),
              ...(matched ? (matched.kind === "arquitecto" ? { designerId: matched.id } : { clientId: matched.id }) : {}),
            },
          });
          setInboxOpen(false);
          setEditing("new");
        }}
      />
      <LostDialog
        opportunity={losing}
        onClose={() => setLosing(null)}
        onConfirm={async (reason, note) => {
          const o = losing!;
          setLosing(null);
          await move(o, "perdida", reason, note);
        }}
      />
      <ApproveDialog opportunity={approving} clients={clientById} projects={projects} designerCandidates={designerCandidates} onClose={() => setApproving(null)} />
    </div>
  );
}

/** Tarjeta del tablero: nombre, quiénes, monto, alerta y días en la etapa. */
function OppCard({
  o,
  clients,
  today,
  onOpen,
  onMove,
  drag,
}: {
  o: Opportunity;
  clients: Map<string, Client>;
  today: string;
  onOpen: () => void;
  onMove: (stage: Stage) => void;
  /** En computadora: se arrastra a otra columna. */
  drag?: { active: boolean; onStart: () => void; onEnd: () => void };
}) {
  const { tv, lang } = useTv();
  const title = opportunityTitle(o, clients);
  const people = opportunitySubtitle(o, clients);
  const amount = opportunityAmount(o);
  const alert = opportunityAlert(o, today);
  const closed = o.stage === "aprobada" || o.stage === "perdida";
  const contact = opportunityContact(o, clients);
  const waUrl = contact ? whatsappUrl(contact.phone, tv("wa_text", { name: contact.name.split(" ")[0], title })) : null;
  const wa = contact && waUrl ? { name: contact.name, url: waUrl } : null;
  const quote = o.quotes[0];
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      draggable={!!drag}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", o.id);
        drag?.onStart();
      }}
      onDragEnd={() => drag?.onEnd()}
      className={cn(
        "flex cursor-pointer flex-col gap-1.5 rounded-lg border border-l-[3px] border-border bg-card px-3 py-2.5 text-left transition-[background-color,opacity] hover:bg-muted/40",
        drag && "cursor-grab active:cursor-grabbing",
        closed && BOARD_CARD_DONE,
        drag?.active && "opacity-50",
      )}
      style={boardCardAccent(STAGE_META[o.stage].color)}
    >
      <div className="flex items-start gap-1">
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-snug font-semibold text-foreground">{title}</span>
          {people && <span className="block truncate text-xs text-muted-foreground">{people}</span>}
        </span>
        <span onClick={(e) => e.stopPropagation()} className="-mt-1 -mr-1.5">
          <RowMenu
            label={tv("move_to")}
            items={STAGES.filter((s) => s !== o.stage).map((s) => ({
              label: `${tv("move_to")} ${tv(`stage_${s}`)}`,
              icon: STAGE_META[s].icon,
              iconColor: STAGE_META[s].color,
              onSelect: () => onMove(s),
            }))}
          />
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Cerrada (aprobada o perdida): su etiqueta a la vista, para no tener que leerla. */}
        {closed && <StageBadge stage={o.stage} />}
        <span className={cn("text-sm tabular-nums", amount == null ? "text-muted-foreground" : "font-medium text-foreground")}>
          {amount == null ? tv("no_amount") : formatMoney(amount)}
        </span>
        {alert && <OpportunityAlert alert={alert} dueOn={o.dueOn} />}
        {o.stage === "perdida" && o.lostReason && <Badge variant="outline">{tv(`lost_${o.lostReason}`)}</Badge>}
      </div>
      <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
        {!closed && <span>{tv("days_in_stage", { n: daysSince(o.stageChangedAt, today) })}</span>}
        {closed && o.closedOn && <span>{formatDateCompact(lang, o.closedOn)}</span>}
        {/* La entrega comprometida con la pieza común de fecha límite (Carlos, 11 dic); atrasada, ya lo dice la cápsula de arriba. */}
        {!closed && o.dueOn && o.stage !== "enviada" && alert !== "vencida" && (
          <span className="flex items-center gap-1">
            {tv("due_label")}
            <DueDate dueDate={o.dueOn} gender="f" />
          </span>
        )}
        {o.stage === "enviada" && o.nextFollowUp && (
          <span className="flex items-center gap-0.5">
            <CalendarClock className="size-3" />
            {tv("follow_short", { d: formatDateCompact(lang, o.nextFollowUp) })}
          </span>
        )}
      </p>
      {/* Abajo, a un toque (como en ClickUp): el responsable, WhatsApp, los archivos y la cotización. */}
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        {o.ownerName && (
          <span
            className="flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-background"
            style={{ backgroundColor: personColor(o.ownerName) }}
            title={`${tv("f_owner")}: ${o.ownerName}`}
          >
            {initials(o.ownerName)}
          </span>
        )}
        {wa && (
          <a href={wa.url} target="_blank" rel="noopener noreferrer" draggable={false} className={squareBtn} title={tv("wa_to", { name: wa.name })} aria-label={tv("wa_to", { name: wa.name })}>
            <WhatsAppIcon brand className="size-3.5" />
          </a>
        )}
        {o.driveFolderUrl && (
          <a href={o.driveFolderUrl} target="_blank" rel="noopener noreferrer" draggable={false} className={squareBtn} title={tv("open_files")} aria-label={tv("open_files")}>
            <FolderOpen />
          </a>
        )}
        {quote && (
          <Link prefetch={false} href={`/cotizacion/${quote.id}`} draggable={false} className={squareBtn} title={tv("open_quote", { n: quote.number })} aria-label={tv("open_quote", { n: quote.number })}>
            <FileText />
          </Link>
        )}
      </div>
    </div>
  );
}

/** Lista: todas (también las cerradas viejas), lo más reciente primero. */
function OppList({
  list,
  clients,
  today,
  onOpen,
}: {
  list: Opportunity[];
  clients: Map<string, Client>;
  today: string;
  onOpen: (o: Opportunity) => void;
}) {
  const { tv, lang } = useTv();
  const rows = [...list].sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.createdAt.localeCompare(a.createdAt));
  if (rows.length === 0) return <EmptyState>{tv("no_results")}</EmptyState>;
  return (
    <>
      <ul className="flex flex-col gap-2 sm:hidden">
        {rows.map((o) => {
          const amount = opportunityAmount(o);
          const alert = opportunityAlert(o, today);
          return (
            <li key={o.id}>
              <button type="button" onClick={() => onOpen(o)} className="flex w-full flex-col gap-1 rounded-lg border border-border bg-card px-3.5 py-3 text-left">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-foreground">{opportunityTitle(o, clients)}</span>
                  <StageBadge stage={o.stage} />
                  {alert && <OpportunityAlert alert={alert} dueOn={o.dueOn} />}
                </span>
                {opportunitySubtitle(o, clients) && <span className="text-xs text-muted-foreground">{opportunitySubtitle(o, clients)}</span>}
                <span className="text-xs text-muted-foreground">
                  {formatDateCompact(lang, o.receivedOn)} · {amount == null ? tv("no_amount") : formatMoney(amount)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card sm:block">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="px-3.5 py-2 text-left font-medium">{tv("f_project")}</th>
              <th className="px-3 py-2 text-left font-medium">{tv("f_stage")}</th>
              <th className="px-3 py-2 text-left font-medium">{tv("f_received")}</th>
              <th className="px-3 py-2 text-left font-medium">{tv("f_owner")}</th>
              <th className="px-3.5 py-2 text-right font-medium">{tv("f_amount")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => {
              const amount = opportunityAmount(o);
              const alert = opportunityAlert(o, today);
              return (
                <tr key={o.id} onClick={() => onOpen(o)} className="cursor-pointer border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="min-w-[260px] px-3.5 py-2">
                    <span className="block font-semibold text-foreground">{opportunityTitle(o, clients)}</span>
                    {opportunitySubtitle(o, clients) && <span className="block text-xs text-muted-foreground">{opportunitySubtitle(o, clients)}</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex flex-wrap items-center gap-1">
                      <StageBadge stage={o.stage} />
                      {alert && <OpportunityAlert alert={alert} dueOn={o.dueOn} />}
                      {o.stage === "perdida" && o.lostReason && <span className="text-xs text-muted-foreground">{tv(`lost_${o.lostReason}`)}</span>}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{formatDateCompact(lang, o.receivedOn)}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{o.ownerName ?? "—"}</td>
                  <td className={cn("whitespace-nowrap px-3.5 py-2.5 text-right tabular-nums", amount == null && "text-muted-foreground")}>
                    {amount == null ? "—" : formatMoney(amount)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** El aviso de la oportunidad: la entrega atrasada con sus días (pieza común) o «Dar seguimiento». */
function OpportunityAlert({ alert, dueOn }: { alert: "vencida" | "seguimiento"; dueOn: string | null }) {
  const { tv } = useTv();
  if (alert === "vencida" && dueOn) return <OverdueBadge dueDate={dueOn} gender="f" label={tv("alert_vencida")} />;
  return <Badge variant="warning">{tv(`alert_${alert}`)}</Badge>;
}
