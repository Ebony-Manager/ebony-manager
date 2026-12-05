"use client";

import * as React from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EbonyMark } from "@/components/brand/ebony-logo";
import {
  FeriadosLogo,
  GoogleDriveLogo,
  GoogleCalendarLogo,
  GmailLogo,
  GoogleLogo,
  JotformLogo,
  VercelLogo,
  AlegraLogo,
} from "@/components/brand/service-logos";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AlegraConfig } from "@/lib/alegra/invoice";
import type { AlegraOption } from "@/lib/alegra/api";
import { PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  alegraSupportReportAction,
  getAlegraOptionsAction,
  saveAlegraConfigAction,
  testAlegraAction,
  testDriveAction,
  syncDriveNamesAction,
  testCalendarAction,
  testGmailAction,
  testJotformAction,
} from "./actions";

export interface RunRow {
  key: string;
  last_ok_at: string | null;
  last_detail: string | null;
  last_error_at: string | null;
  last_error: string | null;
}

export interface ConnectionsData {
  runs: Record<string, RunRow>;
  /** Último envío recibido por formulario: registro, dinero, ponchadas. */
  jotform: Record<string, string | null>;
  holidaysPending: number;
  env: {
    jotform: boolean;
    drive: boolean;
    feriados: boolean;
    cron: boolean;
    alegra: boolean;
  };
  /** Google Calendar: la cuenta (ventas@) y cuántos eventos lleva la app (entregas y cumpleaños). */
  calendar: { owner: string | null; deliveries: number; birthdays: number };
  /** Producto/servicio e impuesto de Alegra elegidos (null = falta elegir). */
  alegraConfig: AlegraConfig | null;
  /** Dirección del MCP de la app (para conectar Claude u otra IA). */
  mcpUrl: string;
  /** La tabla del registro todavía no existe (migración pendiente). */
  missingTable: boolean;
}

type Tk = keyof typeof strings.conexiones;
type Health = "ok" | "error" | "missing" | "unknown" | "info";

const HEALTH_STYLE: Record<Health, string> = {
  ok: "bg-[color-mix(in_oklab,var(--status-ok)_16%,var(--card))] text-[var(--status-ok)]",
  error:
    "bg-[color-mix(in_oklab,var(--status-error)_13%,var(--card))] text-[var(--status-error)]",
  missing:
    "bg-[color-mix(in_oklab,var(--status-warn)_18%,var(--card))] text-[var(--status-warn)]",
  unknown: "bg-muted text-muted-foreground",
  info: "bg-muted text-muted-foreground",
};

const DAY = 86_400_000;
/** ¿Lo último que pasó fue un error? */
const failing = (r?: RunRow) =>
  !!r?.last_error_at && (!r.last_ok_at || r.last_error_at > r.last_ok_at);

/**
 * Settings → Conexiones: una tarjeta por servicio externo con qué hace, de
 * qué depende, dónde se configura, cómo le fue la última vez y, si se puede,
 * una prueba que no cambia nada.
 */
export function ConexionesClient({ data }: { data: ConnectionsData }) {
  const { lang } = useLang();
  const tc = (k: Tk) => t(lang, strings.conexiones[k]);
  // La hora de cargar la página (las fechas relativas no cambian mientras se ve).
  const [now] = React.useState(() => Date.now());

  const ago = (iso: string | null | undefined) => {
    if (!iso) return tc("never");
    const ms = now - new Date(iso).getTime();
    const min = Math.round(ms / 60_000);
    const rtf = new Intl.RelativeTimeFormat(lang === "en" ? "en" : "es", {
      numeric: "auto",
    });
    if (min < 60) return rtf.format(-Math.max(min, 0), "minute");
    if (min < 48 * 60) return rtf.format(-Math.round(min / 60), "hour");
    return rtf.format(-Math.round(ms / DAY), "day");
  };
  const when = (iso: string) =>
    new Date(iso).toLocaleString(lang === "en" ? "en-US" : "es-PA", {
      timeZone: "America/Panama",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });

  const r = data.runs;
  const cronSteps: { key: string; label: Tk }[] = [
    { key: "cron:resumen_almacen", label: "step_resumen" },
    { key: "cron:compras_atrasadas", label: "step_compras" },
    { key: "cron:herramientas_vencidas", label: "step_herramientas" },
    { key: "cron:seguimiento_ventas", label: "step_ventas" },
    { key: "cron:feriados", label: "step_feriados" },
    { key: "cron:calendario", label: "step_calendario" },
    { key: "cron:push", label: "step_push" },
  ];
  const cronLast = r["cron"]?.last_ok_at;
  const cronHealth: Health = !data.env.cron
    ? "missing"
    : failing(r["cron"]) || cronSteps.some((s) => failing(r[s.key]))
      ? "error"
      : !cronLast
        ? "unknown"
        : now - new Date(cronLast).getTime() > 26 * 3_600_000
          ? "error"
          : "ok";
  // Feriados: lo más reciente entre el cron y "Sincronizar ahora".
  const feriadosRun = [r["feriados"], r["cron:feriados"]]
    .filter(Boolean)
    .sort((a, b) => latest(b!) - latest(a!))[0];
  const jotformHealth: Health = !data.env.jotform
    ? "missing"
    : failing(r["jotform:webhook"]) || failing(r["jotform:api"])
      ? "error"
      : r["jotform:webhook"] || Object.values(data.jotform).some(Boolean)
        ? "ok"
        : "unknown";

  return (
    <div className={PAGE_CLASS}>
      <PageHeader title={tc("title")} subtitle={tc("subtitle")} />
      {data.missingTable && (
        <p className="max-w-3xl rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          {tc("missing_table")}
        </p>
      )}

      <div className="grid max-w-5xl grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          logo={<VercelLogo className="size-5" />}
          title={tc("cron_title")}
          desc={tc("cron_desc")}
          envVars={["CRON_SECRET"]}
          configured={data.env.cron}
          health={cronHealth}
          tc={tc}
        >
          <Fact
            label={tc("last_run")}
            value={
              cronLast ? `${ago(cronLast)} · ${when(cronLast)}` : tc("never")
            }
          />
          {cronLast &&
            cronHealth === "error" &&
            !failing(r["cron"]) &&
            now - new Date(cronLast).getTime() > 26 * 3_600_000 && (
              <p className="text-xs text-[var(--status-error)]">
                {tc("cron_late")}
              </p>
            )}
          {failing(r["cron"]) && <ErrorLine run={r["cron"]!} when={when} />}
          <ul className="flex flex-col gap-1 border-t border-border pt-2">
            {cronSteps.map((s) => {
              const run = r[s.key];
              const bad = failing(run);
              return (
                <li key={s.key} className="flex flex-col gap-0.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-foreground/80">{tc(s.label)}</span>
                    <span
                      className={cn(
                        "shrink-0 tabular-nums",
                        bad
                          ? "font-semibold text-[var(--status-error)]"
                          : "text-muted-foreground",
                      )}
                    >
                      {bad
                        ? `${tc("failed")} ${ago(run!.last_error_at)}`
                        : run?.last_ok_at
                          ? ago(run.last_ok_at)
                          : "—"}
                    </span>
                  </div>
                  {bad && (
                    <span className="text-[11px] break-words text-[var(--status-error)]">
                      {run!.last_error}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <Card
          logo={<JotformLogo />}
          title="Jotform"
          desc={tc("jotform_desc")}
          envVars={["JOTFORM_API_KEY"]}
          configured={data.env.jotform}
          health={jotformHealth}
          tc={tc}
          test={testJotformAction}
        >
          <Fact label={tc("jf_registro")} value={ago(data.jotform.registro)} />
          <Fact label={tc("jf_dinero")} value={ago(data.jotform.dinero)} />
          <Fact
            label={tc("jf_ponchadas")}
            value={ago(data.jotform.ponchadas)}
          />
          {failing(r["jotform:webhook"]) && (
            <ErrorLine run={r["jotform:webhook"]!} when={when} />
          )}
          {failing(r["jotform:api"]) && (
            <ErrorLine run={r["jotform:api"]!} when={when} />
          )}
          <p className="text-xs text-muted-foreground">{tc("jotform_note")}</p>
        </Card>

        <Card
          logo={<GoogleDriveLogo />}
          title="Google Drive"
          desc={tc("drive_desc")}
          envVars={[
            "GOOGLE_SERVICE_ACCOUNT_JSON",
            "GOOGLE_DRIVE_ROOT_FOLDER_ID",
          ]}
          configured={data.env.drive}
          health={
            !data.env.drive
              ? "missing"
              : failing(r["drive"])
                ? "error"
                : r["drive"]?.last_ok_at
                  ? "ok"
                  : "unknown"
          }
          tc={tc}
          test={testDriveAction}
          extra={{ label: tc("drive_sync_names"), run: syncDriveNamesAction }}
        >
          <Fact label={tc("last_ok")} value={ago(r["drive"]?.last_ok_at)} />
          {failing(r["drive"]) && <ErrorLine run={r["drive"]!} when={when} />}
        </Card>

        {/* Google Calendar de Ebony (ventas@): entregas de proveedores y cumpleaños. Se pone al día al poner una
            fecha de entrega y en el cron de las 7 a. m. */}
        <Card
          logo={<GoogleCalendarLogo />}
          title="Google Calendar"
          desc={tc("calendar_desc")}
          envVars={["GOOGLE_SERVICE_ACCOUNT_JSON"]}
          configured={!!data.calendar.owner}
          health={!data.calendar.owner ? "missing" : failing(r["cron:calendario"]) ? "error" : r["cron:calendario"]?.last_ok_at || data.calendar.birthdays > 0 ? "ok" : "unknown"}
          tc={tc}
          test={testCalendarAction}
        >
          <Fact label={tc("calendar_account")} value={data.calendar.owner ?? "—"} />
          <Fact label={tc("calendar_events")} value={`${data.calendar.deliveries} ${tc("calendar_deliveries")} · ${data.calendar.birthdays} ${tc("calendar_birthdays")}`} />
          <Fact label={tc("last_sync")} value={ago(r["cron:calendario"]?.last_ok_at)} />
          {failing(r["cron:calendario"]) && <ErrorLine run={r["cron:calendario"]!} when={when} />}
        </Card>

        {/* Gmail de ventas@ (solo lectura): la app trae los adjuntos de las solicitudes de cotización. */}
        <Card
          logo={<GmailLogo />}
          title="Gmail · ventas@"
          desc={tc("gmail_desc")}
          envVars={["GOOGLE_SERVICE_ACCOUNT_JSON"]}
          configured
          health={failing(r["gmail"]) ? "error" : r["gmail"]?.last_ok_at ? "ok" : "unknown"}
          tc={tc}
          test={testGmailAction}
        >
          <Fact label={tc("last_ok")} value={ago(r["gmail"]?.last_ok_at)} />
          <Fact label={tc("gmail_review")} value={ago(r["correo_ventas"]?.last_ok_at)} />
          {failing(r["gmail"]) && <ErrorLine run={r["gmail"]!} when={when} />}
          {failing(r["correo_ventas"]) && <ErrorLine run={r["correo_ventas"]!} when={when} />}
        </Card>

        <Card
          logo={<FeriadosLogo />}
          title="feriados.io"
          desc={tc("feriados_desc")}
          envVars={["FERIADOS_API_KEY"]}
          configured={data.env.feriados}
          health={
            !data.env.feriados
              ? "missing"
              : failing(feriadosRun)
                ? "error"
                : feriadosRun?.last_ok_at
                  ? "ok"
                  : "unknown"
          }
          tc={tc}
        >
          <Fact
            label={tc("last_sync")}
            value={
              feriadosRun?.last_ok_at
                ? `${ago(feriadosRun.last_ok_at)}${feriadosRun.last_detail ? ` · ${feriadosRun.last_detail}` : ""}`
                : tc("never")
            }
          />
          {failing(feriadosRun) && <ErrorLine run={feriadosRun!} when={when} />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "text-xs",
                data.holidaysPending > 0
                  ? "font-semibold text-[var(--status-warn)]"
                  : "text-muted-foreground",
              )}
            >
              {data.holidaysPending} {tc("pending")}
            </span>
            <Link
              href="/settings/feriados"
              className="text-xs font-medium text-primary underline-offset-2 hover:underline"
            >
              {tc("go_feriados")}
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">{tc("feriados_plan")}</p>
        </Card>

        <Card
          logo={<AlegraLogo />}
          title="Alegra"
          desc={tc("alegra_desc")}
          envVars={["ALEGRA_EMAIL", "ALEGRA_TOKEN"]}
          configured={data.env.alegra}
          health={
            !data.env.alegra || !data.alegraConfig
              ? "missing"
              : failing(r["alegra"]) || failing(r["alegra:api"])
                ? "error"
                : r["alegra"]?.last_ok_at
                  ? "ok"
                  : "unknown"
          }
          tc={tc}
          test={testAlegraAction}
        >
          <Fact
            label={tc("alegra_last")}
            value={
              r["alegra"]?.last_ok_at
                ? `${ago(r["alegra"].last_ok_at)}${r["alegra"].last_detail ? ` · ${r["alegra"].last_detail}` : ""}`
                : tc("never")
            }
          />
          {failing(r["alegra"]) && <ErrorLine run={r["alegra"]!} when={when} />}
          {failing(r["alegra:api"]) && (
            <ErrorLine run={r["alegra:api"]!} when={when} />
          )}
          <AlegraSetup
            config={data.alegraConfig}
            enabled={data.env.alegra}
            tc={tc}
          />
          <AlegraSupportReport enabled={data.env.alegra} tc={tc} />
        </Card>

        <Card
          logo={<EbonyMark size={22} />}
          title={tc("mcp_title")}
          desc={tc("mcp_desc")}
          envVars={[]}
          configured
          health={failing(r["mcp"]) ? "error" : r["mcp"]?.last_ok_at ? "ok" : "unknown"}
          tc={tc}
        >
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{data.mcpUrl}</code>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(data.mcpUrl).then(() => toast.success(tc("copied")));
              }}
            >
              {tc("copy")}
            </Button>
          </div>
          <Fact label={tc("mcp_last")} value={r["mcp"]?.last_ok_at ? `${ago(r["mcp"].last_ok_at)}${r["mcp"].last_detail ? ` · ${r["mcp"].last_detail}` : ""}` : tc("never")} />
          {failing(r["mcp"]) && <ErrorLine run={r["mcp"]!} when={when} />}
          <p className="text-xs text-muted-foreground">{tc("mcp_how")}</p>
        </Card>

        <Card
          logo={<GoogleLogo className="size-5" />}
          title={tc("login_title")}
          desc={tc("login_desc")}
          envVars={[]}
          configured
          health="info"
          tc={tc}
        >
          <p className="text-xs text-muted-foreground">{tc("login_note")}</p>
        </Card>
      </div>
    </div>
  );
}

const latest = (r: RunRow) =>
  Math.max(
    r.last_ok_at ? Date.parse(r.last_ok_at) : 0,
    r.last_error_at ? Date.parse(r.last_error_at) : 0,
  );

function Card({
  logo,
  title,
  desc,
  envVars,
  configured,
  health,
  tc,
  test,
  extra,
  children,
}: {
  logo: React.ReactNode;
  title: string;
  desc: string;
  envVars: string[];
  configured: boolean;
  health: Health;
  tc: (k: Tk) => string;
  test?: () => Promise<{ ok: boolean; message: string }>;
  /** Otra acción de la tarjeta (ej. sincronizar nombres de carpetas), con su propio texto. */
  extra?: { label: string; run: () => Promise<{ ok: boolean; message: string }> };
  children: React.ReactNode;
}) {
  const [testing, setTesting] = React.useState(false);
  const [extraRunning, setExtraRunning] = React.useState(false);
  async function runExtra() {
    if (!extra) return;
    setExtraRunning(true);
    try {
      const res = await extra.run();
      if (res.ok) toast.success(res.message, { duration: 8000 });
      else toast.error(res.message, { duration: 12000 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setExtraRunning(false);
    }
  }
  async function runTest() {
    if (!test) return;
    setTesting(true);
    try {
      const res = await test();
      if (res.ok) toast.success(res.message, { duration: 6000 });
      else toast.error(res.message, { duration: 10000 });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setTesting(false);
    }
  }
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
          {logo}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{title}</h2>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-[11px] font-semibold",
                HEALTH_STYLE[health],
              )}
            >
              {tc(`h_${health}`)}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{desc}</p>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 text-sm">{children}</div>
      {(envVars.length > 0 || test) && (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span className="flex flex-wrap gap-1.5">
            {envVars.map((v) => (
              <code
                key={v}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[11px]",
                  configured
                    ? "bg-muted text-muted-foreground"
                    : HEALTH_STYLE.missing,
                )}
              >
                {v}
              </code>
            ))}
            {envVars.length > 0 && (
              <span className="text-[11px] text-muted-foreground">
                {configured ? tc("in_vercel") : tc("missing_in_vercel")}
              </span>
            )}
          </span>
          <span className="flex flex-wrap gap-2">
            {extra && (
              <Button size="sm" variant="outline" disabled={extraRunning || !configured} onClick={() => void runExtra()}>
                {extraRunning && <Loader2 className="size-3.5 animate-spin" />}
                {extra.label}
              </Button>
            )}
            {test && (
              <Button
                size="sm"
                variant="outline"
                disabled={testing || !configured}
                onClick={() => void runTest()}
              >
                {testing && <Loader2 className="size-3.5 animate-spin" />}
                {tc("test")}
              </Button>
            )}
          </span>
        </div>
      )}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right text-foreground/90">{value}</span>
    </div>
  );
}

function ErrorLine({
  run,
  when,
}: {
  run: RunRow;
  when: (iso: string) => string;
}) {
  return (
    <p className="rounded-md bg-[color-mix(in_oklab,var(--status-error)_10%,var(--card))] px-2.5 py-1.5 text-xs break-words text-[var(--status-error)]">
      {when(run.last_error_at!)} · {run.last_error}
    </p>
  );
}

/** Informe completo para el soporte de Alegra (consulta + respuesta de cada recurso, sin la clave), listo para copiar. */
function AlegraSupportReport({ enabled, tc }: { enabled: boolean; tc: (k: Tk) => string }) {
  const [loading, setLoading] = React.useState(false);
  const [text, setText] = React.useState<string | null>(null);

  async function run() {
    setLoading(true);
    const res = await alegraSupportReportAction();
    setLoading(false);
    if (!res.ok) return void toast.error(res.error, { duration: 10000 });
    setText(res.text);
  }

  return (
    <>
      <Button size="sm" variant="ghost" className="self-start" disabled={!enabled || loading} onClick={() => void run()}>
        {loading && <Loader2 className="size-3.5 animate-spin" />}
        {tc("alegra_support")}
      </Button>
      <Dialog open={text !== null} onOpenChange={(o) => !o && setText(null)}>
        <DialogContent className="max-w-[min(95vw,48rem)]">
          <DialogHeader>
            <DialogTitle>{tc("alegra_support")}</DialogTitle>
            <DialogDescription>{tc("alegra_support_desc")}</DialogDescription>
          </DialogHeader>
          <textarea
            readOnly
            value={text ?? ""}
            className="h-[55vh] w-full resize-none rounded-md border border-border bg-muted/30 p-3 font-mono text-xs text-foreground"
          />
          <DialogFooter>
            <Button
              onClick={() => navigator.clipboard.writeText(text ?? "").then(() => toast.success(tc("alegra_support_copied")))}
            >
              {tc("alegra_support_copy")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Qué producto/servicio e impuesto de Alegra llevan las líneas de la factura. */
function AlegraSetup({
  config,
  enabled,
  tc,
}: {
  config: AlegraConfig | null;
  enabled: boolean;
  tc: (k: Tk) => string;
}) {
  const [editing, setEditing] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [options, setOptions] = React.useState<{
    items: AlegraOption[];
    taxes: AlegraOption[];
  } | null>(null);
  const [itemId, setItemId] = React.useState(config?.itemId ?? "");
  const [taxId, setTaxId] = React.useState(config?.taxId ?? "none");
  const [saved, setSaved] = React.useState(config);

  async function open() {
    setLoading(true);
    const res = await getAlegraOptionsAction();
    setLoading(false);
    if (!res.ok) return toast.error(res.error, { duration: 10000 });
    setOptions({ items: res.items, taxes: res.taxes });
    setEditing(true);
  }
  async function save() {
    const item = options?.items.find((i) => i.id === itemId);
    const tax = options?.taxes.find((t) => t.id === taxId);
    if (!item) return toast.error(tc("alegra_pick_item"));
    const next: AlegraConfig = {
      itemId: item.id,
      itemName: item.name,
      taxId: tax?.id ?? null,
      taxName: tax?.name,
      taxPct: tax?.percentage ?? null,
    };
    setLoading(true);
    const res = await saveAlegraConfigAction(next);
    setLoading(false);
    if (!res.ok) return toast.error(res.error);
    setSaved(next);
    setEditing(false);
    toast.success(tc("alegra_saved"));
  }

  if (!editing) {
    return (
      <div className="flex flex-col gap-1.5 border-t border-border pt-2">
        <Fact
          label={tc("alegra_item")}
          value={saved?.itemName ?? tc("alegra_not_chosen")}
        />
        <Fact
          label={tc("alegra_tax")}
          value={
            saved
              ? saved.taxName
                ? `${saved.taxName}${saved.taxPct !== null ? ` (${saved.taxPct}%)` : ""}`
                : tc("alegra_no_tax")
              : tc("alegra_not_chosen")
          }
        />
        <Button
          size="sm"
          variant="outline"
          className="self-start"
          disabled={!enabled || loading}
          onClick={() => void open()}
        >
          {loading && <Loader2 className="size-3.5 animate-spin" />}
          {saved ? tc("alegra_change") : tc("alegra_choose")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {tc("alegra_item")}
        <Select value={itemId} onValueChange={setItemId}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={tc("alegra_pick_item")} />
          </SelectTrigger>
          <SelectContent>
            {options?.items.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {tc("alegra_tax")}
        <Select value={taxId} onValueChange={setTaxId}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{tc("alegra_no_tax")}</SelectItem>
            {options?.taxes.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
                {t.percentage !== null && t.percentage !== undefined
                  ? ` (${t.percentage}%)`
                  : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <p className="text-xs text-muted-foreground">{tc("alegra_setup_hint")}</p>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
          {tc("cancel")}
        </Button>
        <Button
          size="sm"
          disabled={loading || !itemId}
          onClick={() => void save()}
        >
          {tc("save")}
        </Button>
      </div>
    </div>
  );
}
