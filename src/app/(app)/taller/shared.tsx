"use client";

import * as React from "react";
import { CalendarDays, CircleCheck, Paperclip } from "lucide-react";

import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { formatDateCompact } from "@/lib/planilla/format";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { daysSince } from "@/lib/ventas/opportunities";
import { THUMB_WIDTH, photoUrl } from "@/lib/photo-url";
import { StatusBadge } from "@/components/shared/status-badge";
import { ColorSwatch } from "@/components/shared/color-swatch";
import { BOARD_CARD_DONE, boardCardAccent } from "@/components/shared/board-column";
import { cn } from "@/lib/utils";
import { STATUS, TONE_COLOR } from "@/lib/ui/status";
import { ContractorAvatar } from "@/app/(app)/contratistas/contractor-avatar";
import { needsOfficialCode, type TallerPainter, type TallerPerson, type WorkOrder, type WorkOrderFile, type WorkOrderKind, type WorkOrderStatus } from "@/types/taller";
import { WORK_KIND } from "@/lib/ui/work-kinds";
import { registerWorkOrderFilesAction, startWorkOrderUploadAction } from "./actions";

export type Tt = (k: keyof typeof strings.taller, vars?: Record<string, string | number>) => string;

export function useTt() {
  const { lang } = useLang();
  const tt: Tt = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.taller[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, tt };
}

export const statusLabel = (tt: Tt, s: WorkOrderStatus) => tt(`status_${s}`);

export function WorkStatusBadge({ status, tt }: { status: WorkOrderStatus; tt: Tt }) {
  return <StatusBadge status={`work_${status}`}>{statusLabel(tt, status)}</StatusBadge>;
}

/** Foto de la persona (miniatura fija en caché, ver UI-RULES) o su inicial. */
export function PersonAvatar({ person, size = "sm" }: { person: TallerPerson | undefined; size?: "sm" | "md" }) {
  if (!person) return null;
  return (
    <ContractorAvatar
      name={person.name}
      photoUrl={person.photoPath ? photoUrl("employee-photos", person.photoPath, THUMB_WIDTH) : null}
      size={size}
    />
  );
}

export const isOverdue = (o: Pick<WorkOrder, "dueDate" | "status">) =>
  !!o.dueDate && (o.status === "por_hacer" || o.status === "en_proceso") && o.dueDate < todayInPanama();

/** La etiqueta del tipo de trabajo (CNC, Muestras…): ícono y color del registro único WORK_KIND. */
export function WorkKindChip({ kind, tt }: { kind: WorkOrderKind; tt: Tt }) {
  const { icon: Icon, chip, iconClass } = WORK_KIND[kind];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-foreground ${chip}`}>
      <Icon className={`size-3.5 ${iconClass}`} />
      {tt(`kind_${kind}`)}
    </span>
  );
}

/** Días que faltan para la fecha de entrega (0 = hoy). */
export const daysUntil = (dueDate: string) => Math.round((Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${todayInPanama()}T00:00:00Z`)) / 86_400_000);

/**
 * Cuándo hay que entregarlo, a simple vista (tarjeta y ficha), para lo que todavía está por hacer o en proceso:
 * hoy o mañana, una etiqueta amarilla; más adelante, la fecha y «en n días». Atrasado lo dice `OverdueBadge`.
 */
export function DueLabel({ dueDate, tt }: { dueDate: string; tt: Tt }) {
  const { lang } = useLang();
  const n = daysUntil(dueDate);
  if (n <= 1) return <StatusBadge status="work_vence_pronto">{n <= 0 ? tt("due_today") : tt("due_tomorrow")}</StatusBadge>;
  return (
    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap">
      <CalendarDays className="size-3.5" />
      {formatDateCompact(lang, dueDate)}
      <span className="font-medium text-foreground">{`· ${tt("due_in_n", { n })}`}</span>
    </span>
  );
}

/** «Atrasado · 3 días»: cuántos días hace que debió quedar (tarjeta y ficha). */
export function OverdueBadge({ dueDate, tt }: { dueDate: string; tt: Tt }) {
  const n = daysSince(dueDate, todayInPanama());
  return <StatusBadge status="work_atrasado">{`${tt("overdue")} · ${n === 1 ? tt("days_late_1") : tt("days_late_n", { n })}`}</StatusBadge>;
}

// Muestras que se ven en la tarjeta: hasta 6 (una solicitud normal se ve entera; más de eso, «+n más»).
const SAMPLE_ROWS = 6;

/**
 * Tarjeta de un trabajo (tablero y ficha del proyecto). Arriba el tipo (etiqueta con su ícono y color) y el proyecto
 * como título; en el medio qué hay que hacer (CNC) o una fila por muestra con su estado; abajo quién, para cuándo y
 * cuánto va.
 */
export function WorkOrderCard({
  order,
  person,
  painter,
  tt,
  showProject = true,
  onOpen,
}: {
  order: WorkOrder;
  person: TallerPerson | undefined;
  /** Para muestras: el pintor (contratista). */
  painter?: TallerPainter;
  tt: Tt;
  /** En la ficha del proyecto no se repite el proyecto. */
  showProject?: boolean;
  onOpen: () => void;
}) {
  const { lang } = useLang();
  const late = isOverdue(order);
  const isSample = order.kind === "muestra";
  const who = isSample ? painter?.name : person?.name;
  const done = order.samples.filter((x) => x.status === "listo").length;
  const closed = order.status === "listo" || order.status === "cancelado";
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("flex w-full flex-col gap-2 rounded-lg border border-l-[3px] border-border bg-card p-3 text-left transition-[background-color,opacity] hover:bg-muted/40", closed && BOARD_CARD_DONE)}
      style={boardCardAccent(TONE_COLOR[STATUS[`work_${order.status}`].tone])}
    >
      <div className="flex items-start justify-between gap-2">
        {showProject ? (
          <p className="min-w-0 text-sm font-semibold text-foreground">{order.projectName ?? tt("internal")}</p>
        ) : (
          <span />
        )}
        <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {/* Terminado o cancelado: su etiqueta a la vista, para no tener que leerla. */}
          {closed && <WorkStatusBadge status={order.status} tt={tt} />}
          <WorkKindChip kind={order.kind} tt={tt} />
        </span>
      </div>

      {isSample ? (
        order.samples.length > 0 && (
          <ul className="flex flex-col gap-1">
            {order.samples.slice(0, SAMPLE_ROWS).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 text-sm">
                {/* El cuadrito de color, igual que en la ficha: se reconoce la muestra sin leer el código. */}
                <ColorSwatch hex={x.hex} />
                {/* Una línea por muestra. Las de paleta ya traen la marca en el nombre («Sable (SW 6083)»): no se repite. */}
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-foreground">{x.name}</span>
                  {!needsOfficialCode(x.kind) && <span className="text-xs text-muted-foreground">{`\u00a0·\u00a0${tt(`sk_${x.kind}`)}`}</span>}
                </span>
                <StatusBadge status={`work_${x.status}`}>{x.status === "listo" ? tt("sample_done") : tt("status_por_hacer")}</StatusBadge>
              </li>
            ))}
            {/* Última fila: lo que no cabe a la izquierda y el avance a la derecha (el pie queda en una línea). */}
            {(order.samples.length > SAMPLE_ROWS || order.samples.length > 1) && (
              <li className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{order.samples.length > SAMPLE_ROWS ? tt("samples_more", { n: order.samples.length - SAMPLE_ROWS }) : ""}</span>
                {order.samples.length > 1 && (
                  <span className="flex items-center gap-1">
                    <CircleCheck className="size-3.5" />
                    {tt("samples_done", { done, n: order.samples.length })}
                  </span>
                )}
              </li>
            )}
          </ul>
        )
      ) : (
        <p className="text-sm text-foreground">{order.title}</p>
      )}

      {/* Pie en una sola línea: quién, cuándo (o «Atrasado · n días», que ya lo dice todo) y, en CNC, cuántos archivos. */}
      <div className="flex items-center gap-3 border-t border-border pt-2 text-xs text-muted-foreground">
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          {isSample ? <PainterAvatar painter={painter} /> : <PersonAvatar person={person} />}
          <span className="truncate">{who ?? (isSample ? tt("no_painter") : tt("no_assignee"))}</span>
        </span>
        {order.dueDate &&
          (late ? (
            <OverdueBadge dueDate={order.dueDate} tt={tt} />
          ) : !closed ? (
            <DueLabel dueDate={order.dueDate} tt={tt} />
          ) : (
            <span className="flex shrink-0 items-center gap-1">
              <CalendarDays className="size-3.5" />
              {formatDateCompact(lang, order.dueDate)}
            </span>
          ))}
        {!isSample && order.files.length > 0 && (
          <span
            className="flex shrink-0 items-center gap-1"
            title={order.files.length === 1 ? tt("files_1") : tt("files_n", { n: order.files.length })}
            aria-label={order.files.length === 1 ? tt("files_1") : tt("files_n", { n: order.files.length })}
          >
            <Paperclip className="size-3.5" />
            {order.files.length}
          </span>
        )}
      </div>
    </button>
  );
}

/**
 * Sube archivos de un trabajo: cada uno va directo del navegador a Drive (sin pasar por el servidor) y al final se
 * anotan todos juntos en el trabajo (una sola actualización de la pantalla).
 */
export async function uploadWorkOrderFiles(
  workOrderId: string,
  projectId: string | null,
  original: File[],
  link: { sampleId?: string | null; role?: WorkOrderFile["role"] } = {},
): Promise<{ done: number; failed: { name: string; error: string }[] }> {
  const failed: { name: string; error: string }[] = [];
  const uploaded: { driveFileId: string; name: string; mimeType: string | null; sizeBytes: number | null; sampleId?: string | null; role?: WorkOrderFile["role"] }[] = [];
  // Las fotos se achican en el teléfono antes de subir (pesan poco y siempre se pueden descargar).
  const files = await Promise.all(original.map((f) => (f.type.startsWith("image/") ? shrinkImage(f) : Promise.resolve(f))));
  for (const file of files) {
    const type = file.type || "application/octet-stream";
    const session = await startWorkOrderUploadAction(workOrderId, file.name, type, file.size);
    if (!session.ok) {
      failed.push({ name: file.name, error: session.error });
      continue;
    }
    try {
      const res = await fetch(session.data, { method: "PUT", headers: { "Content-Type": type }, body: file });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json().catch(() => null)) as { id?: string } | null;
      if (!json?.id) throw new Error("Drive no devolvió el archivo");
      uploaded.push({ driveFileId: json.id, name: file.name, mimeType: file.type || null, sizeBytes: file.size, sampleId: link.sampleId ?? null, role: link.role ?? "archivo" });
    } catch (err) {
      failed.push({ name: file.name, error: err instanceof Error ? err.message : "Error" });
    }
  }
  if (uploaded.length > 0) {
    const reg = await registerWorkOrderFilesAction(workOrderId, uploaded, projectId);
    if (!reg.ok) return { done: 0, failed: [...failed, ...uploaded.map((u) => ({ name: u.name, error: reg.error }))] };
  }
  return { done: uploaded.length, failed };
}

export function formatSize(n: number | null): string {
  if (n == null) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Achica una foto a 1600 px por lado (JPEG ~0.82). Si el navegador no puede, se sube tal cual. */
export async function shrinkImage(file: File, max = 1600): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Foto (o inicial) del pintor: miniatura fija en caché. */
export function PainterAvatar({ painter, size = "sm" }: { painter: TallerPainter | undefined; size?: "sm" | "md" }) {
  if (!painter) return null;
  return (
    <ContractorAvatar
      name={painter.name}
      photoUrl={painter.photoPath ? photoUrl("contractor-photos", painter.photoPath, THUMB_WIDTH) : null}
      size={size}
    />
  );
}

/** Miniatura de una foto guardada en Drive (pasa por la app; solo para quien tiene Taller). */
export const driveThumb = (driveFileId: string) => `/api/drive/file/${driveFileId}?thumb=1`;
export const driveFile = (driveFileId: string, download = false) => `/api/drive/file/${driveFileId}${download ? "?download=1" : ""}`;
