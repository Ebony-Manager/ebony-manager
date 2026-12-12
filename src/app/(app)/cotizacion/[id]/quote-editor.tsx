"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, CalendarDays, Check, CheckCircle2, ChevronDown, Copy, Download, Languages, Loader2, Lock, Send, Timer, TriangleAlert, Undo2, Waypoints, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import toast from "react-hot-toast";

import {
  formatMoney,
  newSection,
  quoteTotals,
  sectionTotals,
  syncDraftPrices,
  applyGeneralDiscount,
  ownDiscountSections,
  overwriteItemDiscounts,
} from "@/lib/cotizador/pricing";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { cn } from "@/lib/utils";
import { formatDateCompact } from "@/lib/planilla/format";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import {
  isQuoteLocked,
  type CatalogItem,
  type Quote,
  type QuoteAlegra,
  type QuoteDefaults,
  type QuoteOwnerOptions,
  type QuoteSection,
  type QuoteSibling,
  type QuoteStatus,
  type QuoteStatusResult,
  type QuoteImage,
} from "@/types/cotizador";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { projectPath } from "../../proyectos/paths";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  ApproveQuoteDialog,
  RejectQuoteDialog,
  type ApproveChoice,
  DeliveryCheckDialog,
} from "./status-dialogs";
import type { Client } from "@/types/ventas";
import type { DesignerCandidate } from "@/types/designers";
import { quoteWho, validUntil } from "@/lib/cotizador/owner";
import { Textarea } from "@/components/ui/textarea";
import { OwnerPanel } from "./owner-panel";
import { ItemImages } from "./item-images";
import { usePageTitle } from "@/components/shared/page-title";
import { downloadQuotePdf } from "./quote-pdf";
import { isStaleActionError, stashDraft, takeDraft } from "@/lib/stale-action";

const draftKey = (id: string) => `quote-draft:${id}`;
import { ItemsPanel, ItemTabs, type ItemsNavProps } from "./items-nav";
import { duplicateSection, locationGroups, locationSuggestions, moveSection, shiftSection } from "@/lib/cotizador/items";
import {
  copySectionImagesAction,
  createQuoteAction,
  duplicateQuoteAction,
  saveQuoteAction,
  setQuoteStatusAction,
} from "../actions";
import { NumField } from "../num-field";
import { ClientView } from "./client-view";
import { AlegraChip } from "./alegra-chip";
import type { DocumentSettings } from "@/lib/settings/documents";
import { SectionEditor, type BlockKey } from "./section-editor";
import { Viewer3D } from "./viewer-3d";
import { BackLink, PAGE_CLASS, SubTabs, EmptyState } from "@/components/shared/page-header";

type SaveState = "saved" | "pending" | "saving" | "error";
const SAVE_DELAY_MS = 700;

/**
 * Editor de una cotización. Todo es optimista: cada cambio se ve al
 * instante en pantalla y se guarda solo, en segundo plano, a los 0.7 s
 * de dejar de escribir (la cotización completa en una sola llamada). Los
 * guardados van en fila: si llega un cambio mientras uno está en curso,
 * se manda otro al terminar con la versión más reciente.
 *
 * Una cotización nueva (`isNew`, abierta desde /cotizacion/nueva) todavía no
 * existe en la base: se crea con el primer cambio. Si el usuario sale sin
 * tocar nada, no queda ningún borrador vacío.
 */
export function QuoteEditor({
  initialQuote,
  isNew = false,
  catalog,
  defaults,
  canEditCosts,
  clients,
  owners,
  siblings = [],
  designerCandidates = [],
  initialImages = [],
  docs,
  kinds,
  alegra = null,
  alegraEnabled = false,
}: {
  /** Los tipos de ítem (Settings → Cotizaciones). */
  kinds: string[];
  /** La factura de Alegra (si es aprobada) y si la conexión está lista. */
  alegra?: QuoteAlegra | null;
  alegraEnabled?: boolean;
  /** Empresa, banco y Condiciones Generales vigentes (Settings → Cotizaciones). */
  docs: DocumentSettings;
  /** Imágenes de referencia de los ítems. */
  initialImages?: QuoteImage[];
  /** A quién se puede asignar como diseñadora al aprobar (Personal, sin sueldos). */
  designerCandidates?: DesignerCandidate[];
  initialQuote: Quote;
  isNew?: boolean;
  catalog: CatalogItem[];
  defaults: QuoteDefaults;
  canEditCosts: boolean;
  clients: Client[];
  owners: QuoteOwnerOptions;
  /** Sus otras versiones y las otras cotizaciones de la misma oportunidad. */
  siblings?: QuoteSibling[];
  isAdmin?: boolean;
}) {
  const { lang } = useLang();
  const tt = (k: keyof typeof strings.cotizador) =>
    t(lang, strings.cotizador[k]);
  const router = useRouter();

  const [quote, setQuote] = React.useState(() =>
    syncDraftPrices(initialQuote, catalog),
  );
  // Ya enviada: las condiciones con que se envió; en borrador, las vigentes.
  const quoteDocs = (q: Quote): DocumentSettings => ({ ...docs, terms: q.terms ?? docs.terms });
  const [currentId, setCurrentId] = React.useState<string | null>(
    initialQuote.sections[0]?.id ?? null,
  );
  const [tab, setTab] = React.useState<"edit" | "client">("edit");
  const [open, setOpen] = React.useState<Record<BlockKey, boolean>>({
    eb: true,
    sb: true,
    ex: false,
    mg: false,
  });
  const [saveState, setSaveState] = React.useState<SaveState>("saved");
  const [duplicating, setDuplicating] = React.useState(false);
  const [isPersisted, setIsPersisted] = React.useState(!isNew);

  const latest = React.useRef(quote);
  const timer = React.useRef<number | null>(null);
  const inFlight = React.useRef(false);
  const queued = React.useRef(false);
  const persisted = React.useRef(!isNew);
  const creating = React.useRef<Promise<void> | null>(null);
  /** updated_at de lo último que guardamos: si en la base hay otro, alguien más guardó. */
  const expected = React.useRef<string | null>(initialQuote.updatedAt);
  const [conflict, setConflict] = React.useState(false);
  const [images, setImages] = React.useState<QuoteImage[]>(initialImages);
  /** La función que toma la vista 3D como imagen (la pone el visor). */
  const captureRef = React.useRef<(() => string | null) | null>(null);
  const [statusDialog, setStatusDialog] = React.useState<
    "approve" | "reject" | null
  >(null);
  const [statusBusy, setStatusBusy] = React.useState(false);
  /** Reconfirmar los días de entrega antes de marcarla enviada o bajar el PDF del borrador. */
  const [deliveryCheck, setDeliveryCheck] = React.useState<"send" | "pdf" | null>(null);

  // El primer guardado de una cotización nueva la crea y deja la dirección
  // en /cotizacion/<id> (sin recargar); los siguientes la actualizan. Si se
  // pide guardar mientras se está creando (ej. al salir de la pantalla), se
  // espera a que termine para no crearla dos veces. Al salir no se toca la
  // dirección: ya es la de otra página.
  async function persist(q: Quote, { updateUrl = true } = {}) {
    if (!persisted.current && creating.current)
      await creating.current.catch(() => {});
    if (persisted.current) {
      const res = await saveQuoteAction(q, expected.current);
      if (!res.ok) {
        if (res.conflict) setConflict(true);
        throw new Error(res.conflict ? tt("conflict") : res.error);
      }
      expected.current = res.data;
      return;
    }
    creating.current = (async () => {
      const res = await createQuoteAction(q);
      if (!res.ok) throw new Error(res.error);
      expected.current = res.data.updatedAt;
      // El número lo pone la base (COT-2640…): se muestra sin volver a guardar.
      latest.current = { ...latest.current, number: res.data.number };
      setQuote((cur) => ({ ...cur, number: res.data.number }));
    })();
    try {
      await creating.current;
    } finally {
      creating.current = null;
    }
    persisted.current = true;
    setIsPersisted(true);
    if (updateUrl) window.history.replaceState(null, "", `/cotizacion/${q.id}`);
  }

  async function flush() {
    if (inFlight.current) {
      queued.current = true;
      return;
    }
    inFlight.current = true;
    setSaveState("saving");
    try {
      do {
        queued.current = false;
        await persist(latest.current);
      } while (queued.current);
      if (timer.current === null) setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      if (isStaleActionError(err) && persisted.current) {
        // Se publicó una versión nueva con la pantalla abierta: se guarda una copia y se pide recargar;
        // al abrir de nuevo, el cambio se vuelve a aplicar y se guarda solo.
        stashDraft(draftKey(latest.current.id), { quote: latest.current, base: expected.current });
        toast(
          (t) => (
            <span className="flex flex-col gap-2 text-sm">
              {tt("stale_reload_msg")}
              <Button size="sm" onClick={() => { toast.dismiss(t.id); window.location.reload(); }}>
                {tt("stale_reload")}
              </Button>
            </span>
          ),
          { duration: Infinity, id: "stale-action" },
        );
      } else toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      inFlight.current = false;
    }
  }

  // Al abrir: si quedó un cambio sin guardar por una versión nueva de la app, se vuelve a aplicar
  // (solo si nadie guardó la cotización entre tanto).
  React.useEffect(() => {
    if (!persisted.current) return;
    const draft = takeDraft<{ quote: Quote; base: string | null }>(draftKey(latest.current.id));
    if (!draft) return;
    if (draft.base !== expected.current) return void toast(tt("stale_draft_outdated"));
    change(() => draft.quote);
    toast.success(tt("stale_draft_restored"));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir.
  }, []);

  // Bloqueada (enviada, aprobada o rechazada) no se edita; solo el detalle
  // de la vista para el cliente (`whenLocked`).
  function change(fn: (q: Quote) => Quote, { whenLocked = false } = {}) {
    if (conflict) return;
    if (isQuoteLocked(latest.current) && !whenLocked) return;
    const next = fn(latest.current);
    latest.current = next;
    setQuote(next);
    setSaveState("pending");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      void flush();
    }, SAVE_DELAY_MS);
  }

  // Al salir de la pantalla con un cambio todavía en espera, se guarda ya.
  React.useEffect(() => {
    return () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
        timer.current = null;
        const q = latest.current;
        const pendingCreate = creating.current;
        // Solo refs: si se está creando, se espera; luego se crea o se guarda.
        void (async () => {
          if (!persisted.current && pendingCreate)
            await pendingCreate.catch(() => {});
          if (persisted.current) await saveQuoteAction(q, expected.current);
          else await createQuoteAction(q);
        })().catch(() => {});
      }
    };
  }, []);
  React.useEffect(() => {
    if (saveState === "saved") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState]);

  const section =
    quote.sections.find((s) => s.id === currentId) ?? quote.sections[0] ?? null;
  const totals = quoteTotals(quote);
  const secTotals = section ? sectionTotals(section, quote) : null;
  const locked = isQuoteLocked(quote);
  // Nombre de la pestaña: "COT-2640 Teo Zebede · Cotización" (● mientras guarda).
  usePageTitle(
    [
      [quote.number, quoteWho(quote)].filter(Boolean).join(" ") || t(lang, strings.titles.new_quote),
      t(lang, strings.titles.quote),
    ],
    isPersisted && saveState !== "saved",
  );

  const setHeader = (p: Partial<Quote>) => change((q) => ({ ...q, ...p }));
  const { confirm, dialog: confirmDialog } = useConfirm();
  // Al terminar de escribir el descuento general en %: si hay ítems con su propio descuento, pregunta si se respetan
  // o si también se les pone el general.
  const askOverwriteDiscounts = async () => {
    if (quote.discountType !== "pct" || !(quote.discountValue > 0)) return;
    const own = ownDiscountSections(quote);
    if (own.length === 0) return;
    const ok = await confirm({
      title: tt("overwrite_title"),
      message: tt(own.length === 1 ? "overwrite_msg_1" : "overwrite_msg").replace("{n}", String(own.length)).replace("{pct}", String(quote.discountValue)),
      confirmLabel: tt("overwrite_yes").replace("{pct}", String(quote.discountValue)),
      cancelLabel: tt("overwrite_no"),
    });
    if (ok) change((q) => overwriteItemDiscounts(q));
  };
  const setSection = (next: QuoteSection) =>
    change((q) => ({
      ...q,
      sections: q.sections.map((s) => (s.id === next.id ? next : s)),
    }));
  const patchSection = (id: string, fn: (s: QuoteSection) => QuoteSection) =>
    change((q) => ({
      ...q,
      sections: q.sections.map((s) => (s.id === id ? fn(s) : s)),
    }));

  const addSection = () => {
    const id = crypto.randomUUID();
    change((q) => ({
      ...q,
      sections: [
        ...q.sections,
        {
          ...newSection(id, defaults, section?.location ?? ""),
          kind: kinds.includes("Mueble") ? "Mueble" : (kinds[0] ?? "Mueble"),
          // Nace con el descuento general en % (se puede cambiar en su casilla).
          ...(q.discountType === "pct" && q.discountValue > 0 ? { discountType: "pct" as const, discountValue: q.discountValue } : {}),
        },
      ],
    }));
    setCurrentId(id);
  };
  const removeSection = (id: string) => {
    const idx = quote.sections.findIndex((s) => s.id === id);
    const rest = quote.sections.filter((s) => s.id !== id);
    change((q) => ({ ...q, sections: q.sections.filter((s) => s.id !== id) }));
    if (currentId === id) setCurrentId(rest[Math.max(0, idx - 1)]?.id ?? null);
  };

  // La vista 3D se puede plegar; se recuerda en este navegador.
  const [viewerOpen, setViewerOpen] = React.useState(true);
  React.useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencia guardada en el navegador.
      if (window.localStorage.getItem("cotizador.viewer") === "0") setViewerOpen(false);
    } catch {}
  }, []);
  const toggleViewer = () => {
    setViewerOpen((v) => {
      try {
        window.localStorage.setItem("cotizador.viewer", v ? "0" : "1");
      } catch {}
      return !v;
    });
  };

  const navProps: ItemsNavProps = {
    sections: quote.sections,
    rates: quote,
    currentId: section?.id ?? null,
    onSelect: (id) => setCurrentId(id),
    locked,
    onAdd: addSection,
    onDuplicate: (id) => {
      let copyId: string | null = null;
      change((q) => {
        const r = duplicateSection(q.sections, id, () => crypto.randomUUID());
        copyId = r.copyId;
        return { ...q, sections: r.sections };
      });
      if (copyId) {
        setCurrentId(copyId);
        // La copia lleva las imágenes del original (cuando el ítem nuevo ya está guardado).
        const newId: string = copyId;
        if (images.some((i) => i.sectionId === id)) {
          void (async () => {
            try {
              await ensureSaved();
              const res = await copySectionImagesAction(id, newId);
              if (!res.ok) throw new Error(res.error);
              setImages((all) => [...all, ...res.data]);
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Error");
            }
          })();
        }
      }
    },
    onRemove: removeSection,
    onShift: (id, delta) => change((q) => ({ ...q, sections: shiftSection(q.sections, id, delta) })),
    onMove: (id, beforeId) => change((q) => ({ ...q, sections: moveSection(q.sections, id, beforeId) })),
  };

  /** El ítem tiene que existir en la base antes de colgarle una imagen: se guarda ya. */
  async function ensureSaved() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    await flush();
    while (inFlight.current) await new Promise((r) => window.setTimeout(r, 100));
    if (!persisted.current) throw new Error(tt("save_error"));
  }

  /** Antes de cambiar el estado, lo que falte por guardar se guarda. */
  async function settle() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
      void flush();
    }
    while (inFlight.current)
      await new Promise((r) => window.setTimeout(r, 100));
  }

  // Se aprobó aquí mismo: la factura de Alegra se está creando en segundo plano.
  const [justApproved, setJustApproved] = React.useState(false);

  function applyStatus(res: QuoteStatusResult) {
    const patch = {
      status: res.status,
      sentOn: res.sentOn,
      closedOn: res.closedOn,
      followUpOn: res.followUpOn,
      projectId: res.projectId,
    };
    latest.current = { ...latest.current, ...patch };
    setQuote((cur) => ({ ...cur, ...patch }));
    expected.current = res.updatedAt;
    if (res.status === "APROBADA") setJustApproved(true);
  }

  async function runStatus(
    status: QuoteStatus,
    input: Parameters<typeof setQuoteStatusAction>[2] = {},
  ) {
    setStatusBusy(true);
    try {
      await settle();
      const res = await setQuoteStatusAction(
        quote.id,
        status,
        input,
        quote.opportunityId,
      );
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      applyStatus(res.data);
      setStatusDialog(null);
      const projectId = res.data.projectId;
      if (status === "APROBADA" && quote.opportunityId && projectId) {
        toast.success(
          () => (
            <span className="flex items-center gap-2">
              {tt("st_changed")}
              <Link
                href={projectPath(projectId)}
                className="font-semibold text-primary underline-offset-2 hover:underline"
              >
                {tt("open_project")}
              </Link>
            </span>
          ),
          { duration: 6000 },
        );
      } else toast.success(status === "BORRADOR" ? tt("st_reopened") : tt("st_changed"), { duration: status === "BORRADOR" ? 6000 : undefined });
      router.refresh();
    } finally {
      setStatusBusy(false);
    }
  }

  function onSend() {
    if (!quoteWho(quote)) return void toast.error(tt("st_need_owner"));
    setDeliveryCheck("send");
  }

  function downloadPdf() {
    void downloadQuotePdf(latest.current, images, quoteDocs(latest.current)).catch((err) => toast.error(err instanceof Error ? err.message : "Error"));
  }

  /** Los días ya confirmados (y cambiados si hizo falta): ahora sí, enviar o bajar el PDF. */
  async function onDeliveryConfirmed(days: number, alsoSend: boolean) {
    const mode = deliveryCheck;
    if (days !== latest.current.deliveryDays) change((q) => ({ ...q, deliveryDays: days }));
    if (mode === "send") {
      await runStatus("ENVIADA");
    } else {
      // Bajar el PDF y, si se marcó la casilla, dejarla enviada: primero se marca (así el PDF sale con las
      // condiciones que quedan fijas al enviar) y después se descarga.
      if (alsoSend) {
        if (!quoteWho(latest.current)) {
          setDeliveryCheck(null);
          return void toast.error(tt("st_need_owner"));
        }
        await runStatus("ENVIADA");
      }
      setDeliveryCheck(null);
      downloadPdf();
    }
    setDeliveryCheck(null);
  }

  async function onDuplicate() {
    setDuplicating(true);
    try {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
        timer.current = null;
        await persist(latest.current);
        setSaveState("saved");
      }
      const id = await duplicateQuoteAction(quote.id);
      toast.success(tt("version_created"));
      router.push(`/cotizacion/${id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setDuplicating(false);
    }
  }

  const statusLabel = (s: QuoteStatus) => tt(`status_${s}`);
  const canStatus = isPersisted && !statusBusy && !conflict;
  const shortDate = (iso: string) => formatDateCompact(lang, iso);
  const panelTitle = "text-sm font-semibold text-foreground";
  const money = "text-right tabular-nums";

  const nameCell = (s: Pick<QuoteSection, "location" | "name">) => (
    <span className="flex min-w-0 items-baseline gap-1.5">
      {s.location && (
        <span className="text-xs text-muted-foreground">
          {s.location}
        </span>
      )}
      <span className="truncate font-semibold text-foreground">
        {s.name || tt("sec_unnamed")}
      </span>
    </span>
  );

  return (
    <div className={PAGE_CLASS}>
      {/* Encabezado: el cliente es lo que más se ve */}
      {conflict && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          <span className="flex items-center gap-2">
            <TriangleAlert className="size-4 shrink-0" />
            {tt("conflict")}
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-destructive/40 bg-card px-2.5 py-1 text-xs font-medium"
          >
            {tt("reload")}
          </button>
        </div>
      )}
      <header className="flex flex-col gap-3">
        {/* Arriba: volver, si se guardó y un solo menú de acciones. */}
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1">
            <BackLink href="/cotizacion" label={tt("title")} />
            {quote.opportunityId && (
              <Link
                href={`/cotizacion/seguimiento?abrir=${quote.opportunityId}`}
                title={tt("from_follow_up")}
                className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <Waypoints className="size-3.5" />
                <span className="hidden sm:inline">{tt("from_follow_up")}</span>
              </Link>
            )}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
              aria-live="polite"
              title={
                saveState === "saved"
                  ? tt(isPersisted ? "save_saved" : "save_new")
                  : saveState === "error"
                    ? tt("save_error")
                    : tt("save_saving")
              }
            >
              {saveState === "saved" && isPersisted && <Check className="size-3.5 text-[var(--status-ok)]" />}
              {(saveState === "saving" || saveState === "pending") && <Loader2 className="size-3.5 animate-spin" />}
              {saveState === "error" && <TriangleAlert className="size-3.5 text-destructive" />}
              <span className={cn(saveState !== "error" && "hidden sm:inline")}>
                {saveState === "saved"
                  ? tt(isPersisted ? "save_saved" : "save_new")
                  : saveState === "error"
                    ? tt("save_error")
                    : tt("save_saving")}
              </span>
              {saveState === "error" && (
                <button type="button" onClick={() => void flush()} className="underline">
                  {tt("save_retry")}
                </button>
              )}
            </span>
            {isPersisted && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant={quote.status === "BORRADOR" ? "default" : "outline"} disabled={statusBusy || duplicating || conflict}>
                    {statusBusy || duplicating ? <Loader2 className="size-3.5 animate-spin" /> : null}
                    {tt("actions")}
                    <ChevronDown className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-52">
                  {quote.status === "BORRADOR" && (
                    <DropdownMenuItem onSelect={onSend} disabled={!canStatus}>
                      <Send className="size-4" />
                      {tt("st_send")}
                    </DropdownMenuItem>
                  )}
                  {(quote.status === "BORRADOR" || quote.status === "ENVIADA") && (
                    <>
                      <DropdownMenuItem onSelect={() => setStatusDialog("approve")} disabled={!canStatus}>
                        <CheckCircle2 className="size-4 text-[var(--status-ok)]" />
                        {tt("st_approve_action")}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setStatusDialog("reject")} disabled={!canStatus}>
                        <XCircle className="size-4 text-destructive" />
                        {tt("st_reject_action")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}
                  <DropdownMenuItem onSelect={() => (quote.status === "BORRADOR" ? setDeliveryCheck("pdf") : downloadPdf())}>
                    <Download className="size-4" />
                    {tt("pdf_download")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void onDuplicate()} title={tt("duplicate_version_hint")}>
                    <Copy className="size-4" />
                    {tt("duplicate_version")}
                  </DropdownMenuItem>
                  {quote.status === "ENVIADA" && (
                    <DropdownMenuItem onSelect={() => void runStatus("BORRADOR")} disabled={!canStatus} title={tt("st_reopen_hint")}>
                      <Undo2 className="size-4" />
                      {tt("st_reopen")}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground tabular-nums">
            {quote.number || tt("number_pending")}
            <StatusBadge status={`quote_${quote.status}`}>{statusLabel(quote.status)}</StatusBadge>
            {quote.status === "APROBADA" && alegraEnabled && <AlegraChip quoteId={quote.id} initial={alegra} justApproved={justApproved} />}
          </p>
          <h1 className={cn("truncate text-xl font-semibold", quoteWho(quote) ? "text-foreground" : "text-muted-foreground")}>
            {quoteWho(quote) || tt("own_none")}
          </h1>
          {(quote.projectName || (quote.clientName && quote.designerName)) && (
            <p className="truncate text-sm text-muted-foreground">
              {[quote.projectName, quote.clientName ? quote.designerName : ""].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>

        {(locked || siblings.length > 0) && (
          <div className="flex flex-col gap-2">
            {locked && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border bg-muted/50 px-3.5 py-2.5 text-sm text-muted-foreground">
                <Lock className="size-4 shrink-0" />
                {quote.status === "ENVIADA" && quote.sentOn && (
                  <span>
                    {tt("st_sent_on")} {shortDate(quote.sentOn)}
                    {quote.followUpOn &&
                      ` · ${tt("st_follow_up")} ${shortDate(quote.followUpOn)}`}
                    .
                  </span>
                )}
                {quote.status !== "ENVIADA" && quote.closedOn && (
                  <span>
                    {tt("st_closed_on")} {shortDate(quote.closedOn)}.
                  </span>
                )}
                {quote.status === "ENVIADA" ? (
                  <span>
                    {tt("st_locked_sent")}{" "}
                    <button
                      type="button"
                      disabled={!canStatus}
                      onClick={() => void runStatus("BORRADOR")}
                      title={tt("st_reopen_hint")}
                      className="font-medium text-foreground underline underline-offset-2 hover:text-primary disabled:opacity-50"
                    >
                      {tt("st_edit_sent")}
                    </button>
                  </span>
                ) : (
                  <span>{tt("st_locked")}</span>
                )}
                {quote.status === "APROBADA" && quote.projectId && (
                  <Link
                    href={projectPath(quote.projectId)}
                    className="font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    {tt("open_project")}
                  </Link>
                )}
              </div>
            )}
            {siblings.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">{tt("versions")}:</span>
                <span className="rounded-md border border-primary px-2 py-0.5 font-semibold tabular-nums">
                  {quote.number}
                </span>
                {siblings.map((sib) => (
                  <Link
                    key={sib.id}
                    prefetch={false}
                    href={`/cotizacion/${sib.id}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 tabular-nums hover:bg-muted/40"
                  >
                    {sib.number}
                    <StatusBadge status={`quote_${sib.status}`}>{statusLabel(sib.status)}</StatusBadge>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        <fieldset
          disabled={locked}
          className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0"
        >
          {/* Para quién es: un chip (se abre para cambiarlo). */}
          <OwnerPanel
            quote={quote}
            clients={clients}
            owners={owners}
            tt={tt}
            onChange={(p) => setHeader(p)}
          />

          {/* Fecha, entrega, validez e idioma: cada uno se cambia por separado. */}
          <HeaderChip icon={CalendarDays} label={tt("f_date")} value={shortDate(quote.quoteDate)}>
            <Input
              type="date"
              className="block h-9 appearance-none text-left"
              value={quote.quoteDate}
              onChange={(e) => e.currentTarget.value && setHeader({ quoteDate: e.currentTarget.value })}
              aria-label={tt("f_date")}
            />
          </HeaderChip>
          <HeaderChip icon={Timer} label={tt("f_delivery")} value={`${quote.deliveryDays} ${tt("unit_days")}`}>
            <NumField
              value={quote.deliveryDays}
              onChange={(n) => setHeader({ deliveryDays: Math.max(0, Math.round(n)) })}
              suffix={tt("unit_days")}
              inputWidth={48}
              className="h-9 justify-between"
              aria-label={tt("f_delivery")}
            />
          </HeaderChip>
          <HeaderChip icon={CalendarCheck} label={tt("valid_until")} value={`${tt("valid_until")} ${shortDate(validUntil(quote.quoteDate, quote.validDays))}`}>
            <NumField
              value={quote.validDays}
              onChange={(n) => setHeader({ validDays: Math.max(0, Math.round(n)) })}
              suffix={tt("unit_cal_days")}
              inputWidth={48}
              className="h-9 justify-between"
              aria-label={tt("f_valid")}
            />
          </HeaderChip>
          <HeaderChip icon={Languages} label={tt("f_lang")} value={quote.lang === "en" ? "English" : "Español"}>
            <SegmentedFilter
              value={quote.lang}
              onChange={(v) => setHeader({ lang: v === "en" ? "en" : "es" })}
              options={[
                { value: "es", label: "Español" },
                { value: "en", label: "English" },
              ]}
            />
          </HeaderChip>
        </fieldset>
      </header>

      <SubTabs
        value={tab}
        onChange={setTab}
        tabs={(["edit", "client"] as const).map((v) => ({
          value: v,
          label: v === "edit" ? tt("tab_edit") : tt("tab_client"),
        }))}
        end={
          canEditCosts && (
            <Link
              href="/cotizacion/costos"
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              {tt("costs_link")}
            </Link>
          )
        }
      />

      {tab === "client" ? (
        <ClientView
          quote={quote}
          docs={quoteDocs(quote)}
          images={images}
          onDetail={(pdfDetail) =>
            change((q) => ({ ...q, pdfDetail }), { whenLocked: true })
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {/* Celular: pestañas que se deslizan; "Ver todos" abre la lista. */}
          <div className="lg:hidden">
            <ItemTabs {...navProps} />
          </div>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[250px_minmax(0,1fr)] 2xl:grid-cols-[270px_minmax(0,1fr)_340px]">
            {/* Computadora: la lista de ítems por ubicación, fija al hacer scroll. */}
            <nav aria-label={tt("items_title")} className="hidden min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-2.5 lg:row-span-2 2xl:row-span-1 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)]">
              <h2 className={cn(panelTitle, "px-1.5 pt-0.5")}>
                {tt("items_title")} ({quote.sections.length})
              </h2>
              <ItemsPanel {...navProps} />
            </nav>

            <div className="flex min-w-0 flex-col gap-4">
              {section ? (
                <fieldset
                  disabled={locked}
                  className="m-0 min-w-0 rounded-lg border border-border bg-card p-3.5"
                >
                  <SectionEditor
                    key={section.id}
                    section={section}
                    rates={quote}
                    kinds={kinds}
                    catalog={catalog}
                    canEditCosts={canEditCosts}
                    open={open}
                    onToggle={(k) => setOpen((o) => ({ ...o, [k]: !o[k] }))}
                    onChange={setSection}
                    locations={locationSuggestions(quote.sections)}
                    extra={
                      <ItemImages
                        key={section.id}
                        quoteId={quote.id}
                        sectionId={section.id}
                        images={images.filter((i) => i.sectionId === section.id)}
                        locked={locked}
                        ensureSaved={ensureSaved}
                        capture3d={() => (viewerOpen ? (captureRef.current?.() ?? null) : null)}
                        allow3d={section.priceMode !== "direct"}
                        onChange={(list) => setImages((all) => [...all.filter((i) => i.sectionId !== section.id), ...list])}
                      />
                    }
                  />
                </fieldset>
              ) : (
                <EmptyState size="page">
                  {tt("sec_empty")}
                </EmptyState>
              )}
            </div>

            <aside className="flex min-w-0 flex-col gap-4 lg:col-start-2 2xl:sticky 2xl:top-4 2xl:col-start-3 2xl:row-start-1">
              {/* Vista 3D plegable: cerrada, una barra; abierta, "Ocultar" encima. */}
              {section && section.priceMode !== "direct" &&
                (viewerOpen ? (
                  <button type="button" onClick={toggleViewer} aria-expanded className="-mb-2.5 flex items-center gap-1 self-end text-xs text-muted-foreground hover:text-foreground">
                    {tt("viewer_hide_full")}
                    <ChevronDown className="size-3.5 rotate-180" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={toggleViewer}
                    aria-expanded={false}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-left hover:bg-muted/40"
                  >
                    <span className={panelTitle}>{tt("viewer_toggle")}</span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {tt("viewer_show")}
                      <ChevronDown className="size-3.5" />
                    </span>
                  </button>
                ))}
            {section && section.priceMode !== "direct" && viewerOpen && (
              <Viewer3D
                captureRef={captureRef}
                section={section}
                onMoveLine={(lineId, wall, x, y) =>
                  patchSection(section.id, (s) => ({
                    ...s,
                    lines: s.lines.map((l) =>
                      l.id === lineId ? { ...l, wall, posX: x, posY: y } : l,
                    ),
                  }))
                }
                onHostLine={(lineId, hostLineId) =>
                  patchSection(section.id, (s) => ({
                    ...s,
                    lines: s.lines.map((l) =>
                      l.id === lineId ? { ...l, hostLineId } : l,
                    ),
                  }))
                }
                onShape={(wallShape, cornerAt) =>
                  patchSection(section.id, (s) => ({
                    ...s,
                    wallShape,
                    cornerAt,
                  }))
                }
                onReset={() =>
                  patchSection(section.id, (s) => ({
                    ...s,
                    lines: s.lines.map((l) => ({
                      ...l,
                      wall: null,
                      posX: null,
                      posY: null,
                      hostLineId: null,
                    })),
                  }))
                }
              />
            )}

            {section && secTotals && section.priceMode !== "direct" && (
              <div className="rounded-lg overflow-hidden border border-border bg-card">
                <h2
                  className={cn(
                    panelTitle,
                    "border-b border-border px-3.5 py-2.5",
                  )}
                >
                  {tt("breakdown_title")}
                </h2>
                <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 p-3.5 text-sm">
                  <dt className="text-foreground/80">{tt("block_ebony")}</dt>
                  <dd className={money}>{formatMoney(secTotals.ebony)}</dd>
                  <dt className="pl-3 text-[11px] text-muted-foreground">
                    {tt("bk_util")} {section.utilPct}%
                  </dt>
                  <dd
                    className={cn(money, "text-[11px] text-muted-foreground")}
                  >
                    +{formatMoney(secTotals.util)}
                  </dd>
                  <dt className="text-foreground/80">{tt("block_subs")}</dt>
                  <dd className={money}>{formatMoney(secTotals.sub)}</dd>
                  {secTotals.sub > 0 && (
                    <>
                      <dt className="pl-3 text-[11px] text-muted-foreground">
                        {tt("bk_margin")} {section.subMarginPct}%
                      </dt>
                      <dd
                        className={cn(
                          money,
                          "text-[11px] text-muted-foreground",
                        )}
                      >
                        +{formatMoney(secTotals.subTotal - secTotals.sub)}
                      </dd>
                    </>
                  )}
                  <dt className="text-foreground/80">{tt("block_extras")}</dt>
                  <dd className={money}>{formatMoney(secTotals.extras)}</dd>
                  {secTotals.commission > 0 && (
                    <>
                      <dt className="pl-3 text-[11px] text-muted-foreground">
                        {tt("bk_commission")} {quote.commissionPct}%
                      </dt>
                      <dd
                        className={cn(
                          money,
                          "text-[11px] text-muted-foreground",
                        )}
                      >
                        +{formatMoney(secTotals.commission)}
                      </dd>
                    </>
                  )}
                  <dt className="pl-3 text-[11px] text-muted-foreground">
                    {tt("bk_ccf")} {quote.ccfPct}%
                  </dt>
                  <dd
                    className={cn(money, "text-[11px] text-muted-foreground")}
                  >
                    +{formatMoney(secTotals.ccf)}
                  </dd>
                  {secTotals.qty > 1 && (
                    <>
                      <dt className="mt-1.5 border-t border-border pt-2 text-foreground/80">
                        {tt("per_unit")}
                      </dt>
                      <dd className={cn(money, "mt-1.5 border-t border-border pt-2")}>
                        {formatMoney(secTotals.unit)}
                      </dd>
                      <dt className="text-foreground/80">{tt("sec_qty")}</dt>
                      <dd className={money}>× {secTotals.qty}</dd>
                    </>
                  )}
                  {secTotals.discount > 0 && (
                    <>
                      <dt className="mt-1.5 border-t border-border pt-2 text-foreground/80">{tt("item_before_discount")}</dt>
                      <dd className={cn(money, "mt-1.5 border-t border-border pt-2")}>{formatMoney(secTotals.gross)}</dd>
                      <dt className="text-foreground/80">
                        {tt("item_discount")}
                        {secTotals.discountPct !== null ? ` ${secTotals.discountPct}%` : ""}
                      </dt>
                      <dd className={money}>−{formatMoney(secTotals.discount)}</dd>
                    </>
                  )}
                  <dt className="mt-1.5 border-t border-border pt-2">
                    {nameCell(section)}
                  </dt>
                  <dd
                    className={cn(
                      money,
                      "mt-1.5 border-t border-border pt-2 text-base font-bold",
                    )}
                  >
                    {formatMoney(secTotals.total)}
                  </dd>
                </dl>
              </div>
            )}


              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <h2 className={cn(panelTitle, "border-b border-border px-3.5 py-2.5")}>
                  {tt("total_title")}
                </h2>
                <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
                  <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 p-3.5 text-sm">
                    {/* Por ubicación (el detalle de cada ítem está en la lista). */}
                    {locationGroups(quote.sections, quote).map((g) => (
                      <React.Fragment key={g.key}>
                        <dt className="min-w-0 truncate text-foreground/80">
                          {g.label || tt("sec_no_location")}
                          <span className="ml-1.5 text-xs text-muted-foreground">({g.sections.length})</span>
                        </dt>
                        <dd className={money}>{formatMoney(g.gross)}</dd>
                      </React.Fragment>
                    ))}
                  <dt className="mt-1 border-t border-border pt-2 text-foreground/80">
                    {tt("subtotal")}
                  </dt>
                  <dd className={cn(money, "mt-1 border-t border-border pt-2")}>
                    {formatMoney(totals.gross)}
                  </dd>
                  <dt className="flex items-center gap-2 text-foreground/80">
                    {tt("discount")}
                    <span className="inline-flex h-7 items-center rounded-md border border-input bg-card pr-0.5 pl-1.5 focus-within:border-ring">
                      <NumField
                        value={quote.discountValue}
                        onChange={(n) => change((q) => applyGeneralDiscount(q, { discountType: q.discountType, discountValue: n }))}
                        onCommit={() => void askOverwriteDiscounts()}
                        locked={false}
                        inputWidth={46}
                        className="h-auto border-0 px-0 focus-within:ring-0"
                        aria-label={tt("discount")}
                      />
                      <button
                        type="button"
                        title={tt("discount_toggle")}
                        onClick={() =>
                          change((q) => applyGeneralDiscount(q, { discountType: q.discountType === "pct" ? "amount" : "pct", discountValue: q.discountValue }))
                        }
                        className="ml-1 bg-muted px-1.5 text-[11px] leading-[20px] text-foreground/80 hover:bg-accent"
                      >
                        {quote.discountType === "pct" ? "%" : "$"}
                      </button>
                    </span>
                  </dt>
                  <dd className={money} title={tt("general_discount_hint")}>
                    {totals.allDiscounts > 0.004 ? `−${formatMoney(totals.allDiscounts)}` : "—"}
                  </dd>
                  {/* Comisión de la arquitecta: va repartida dentro del precio de cada ítem (el cliente no la ve) y
                      sale del precio ya con todos los descuentos. */}
                  <dt className="flex items-center gap-2 text-foreground/80">
                    {tt("quote_commission")}
                    <span className="inline-flex h-7 items-center rounded-md border border-input bg-card pr-1.5 pl-1.5 focus-within:border-ring">
                      <NumField
                        value={quote.commissionPct}
                        onChange={(n) => setHeader({ commissionPct: Math.min(100, Math.max(0, n)) })}
                        locked={false}
                        suffix="%"
                        inputWidth={36}
                        className="h-auto border-0 px-0 focus-within:ring-0"
                        aria-label={tt("quote_commission")}
                      />
                    </span>
                  </dt>
                  <dd className={cn(money, "text-[11px] text-muted-foreground")} title={tt("quote_commission_hint")}>
                    {totals.commission > 0 ? formatMoney(totals.commission) : "—"}
                  </dd>
                  <dt className="flex items-center gap-2 text-foreground/80">
                    {tt("quote_ccf")}
                    <span className="inline-flex h-7 items-center rounded-md border border-input bg-card pr-1.5 pl-1.5 focus-within:border-ring">
                      <NumField
                        value={quote.ccfPct}
                        onChange={(n) => setHeader({ ccfPct: Math.min(100, Math.max(0, n)) })}
                        locked={false}
                        suffix="%"
                        inputWidth={36}
                        className="h-auto border-0 px-0 focus-within:ring-0"
                        aria-label={tt("quote_ccf")}
                      />
                    </span>
                  </dt>
                  <dd className={cn(money, "text-[11px] text-muted-foreground")}>{tt("quote_in_prices")}</dd>
                  {/* ITBMS editable por cotización (ej. 0% para un cliente exento). */}
                  <dt className="flex items-center gap-2 text-foreground/80">
                    ITBMS
                    <span className="inline-flex h-7 items-center rounded-md border border-input bg-card pr-1.5 pl-1.5 focus-within:border-ring">
                      <NumField
                        value={quote.itbmsPct}
                        onChange={(n) => setHeader({ itbmsPct: Math.min(100, Math.max(0, n)) })}
                        locked={false}
                        suffix="%"
                        inputWidth={36}
                        className="h-auto border-0 px-0 focus-within:ring-0"
                        aria-label="ITBMS"
                      />
                    </span>
                  </dt>
                  <dd
                    className={cn(money, "text-[11px] text-muted-foreground")}
                  >
                    {formatMoney(totals.tax)}
                  </dd>
                  <dt className="mt-1 border-t border-border pt-2 font-semibold">
                    {tt("total")}
                  </dt>
                  <dd
                    className={cn(
                      money,
                      "mt-1 border-t border-border pt-2 text-lg font-bold",
                    )}
                  >
                    {formatMoney(totals.total)}
                  </dd>
                  </dl>
                </fieldset>
              </div>

            <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3.5">
              <h2 id="quote-notes-title" className={panelTitle}>{tt("f_notes")}</h2>
              <Textarea
                aria-labelledby="quote-notes-title"
                disabled={locked}
                value={quote.notes}
                onChange={(e) => setHeader({ notes: e.currentTarget.value })}
                placeholder={tt("f_notes_ph")}
                rows={3}
              />
            </div>
            </aside>
          </div>
        </div>
      )}

      <ApproveQuoteDialog
        quote={quote}
        open={statusDialog === "approve"}
        siblings={siblings}
        projects={owners.projects}
        designerCandidates={designerCandidates}
        onClose={() => setStatusDialog(null)}
        onConfirm={(c: ApproveChoice) =>
          runStatus("APROBADA", {
            projectName: c.projectName,
            projectId: c.projectId,
            also: c.also,
            designerIds: c.designerIds,
          })
        }
      />
      <RejectQuoteDialog
        quote={quote}
        open={statusDialog === "reject"}
        siblings={siblings}
        onClose={() => setStatusDialog(null)}
        onConfirm={(lostReason, lostNote) =>
          runStatus("RECHAZADA", { lostReason, lostNote })
        }
      />
      <DeliveryCheckDialog mode={deliveryCheck} days={quote.deliveryDays} onClose={() => setDeliveryCheck(null)} onConfirm={onDeliveryConfirmed} />
      {confirmDialog}
    </div>
  );
}

/**
 * Un dato del encabezado (fecha, entrega, validez, idioma) como chip: se ve
 * el valor y, al tocarlo, se abre un recuadro chico solo con ese campo.
 */
function HeaderChip({ icon: Icon, label, value, children }: { icon: LucideIcon; label: string; value: string; children: React.ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={label}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm text-foreground hover:bg-muted/40 disabled:cursor-default disabled:hover:border-border"
        >
          <Icon className="size-3.5 text-muted-foreground" />
          <span className="sr-only">{label}: </span>
          {value}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-auto min-w-52 flex-col gap-2 p-3">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {children}
      </PopoverContent>
    </Popover>
  );
}
