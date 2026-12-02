"use client";

import * as React from "react";

import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { StatusBadge } from "@/components/shared/status-badge";
import { ColorSwatch } from "@/components/shared/color-swatch";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { photoUrl, THUMB_WIDTH } from "@/lib/photo-url";
import { Anvil, Armchair, BadgeCheck, CircleCheck, Frame, GripHorizontal, Image as ImageIcon, Lightbulb, PaintBucket, Presentation, Ruler, UserRound, type LucideIcon } from "lucide-react";
import { STATUS, TONE_COLOR } from "@/lib/ui/status";
import { cn } from "@/lib/utils";
import type { ItemFeature } from "@/lib/diseno/features";
import { STAGE_STEP, hasStepFile } from "@/lib/diseno/steps";
import { formatDateCompact } from "@/lib/planilla/format";
import { useField } from "@/components/shared/field";
import { shrinkImage } from "@/app/(app)/taller/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DESIGN_STAGES, STAGE_LATE_DAYS, type DesignerOption, type ItemFileKind, type ItemStage, type ProjectItem } from "@/types/diseno";
import { startItemUploadAction, type UploadedFile } from "./actions";

export type Td = (k: keyof typeof strings.diseno, vars?: Record<string, string | number>) => string;

export function useTd() {
  const { lang } = useLang();
  const td: Td = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.diseno[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, td };
}

export const stageLabel = (td: Td, s: ItemStage) => td(`stage_${s}`);

export function ItemStageBadge({ stage, td }: { stage: ItemStage; td: Td }) {
  return <StatusBadge status={`item_${stage}`}>{stageLabel(td, stage)}</StatusBadge>;
}

/** Días completos que lleva el ítem en su etapa. */
export function daysInStage(item: Pick<ProjectItem, "stageSince">, now = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(item.stageSince)) / 86_400_000));
}

/** Atrasado: lleva más de 7 días en la misma etapa de diseño (no cuenta en producción ni con el área sin lista). */
export function isLate(item: Pick<ProjectItem, "stageSince" | "stage" | "areaNotReady" | "waitingClient">, now = Date.now()): boolean {
  return item.stage !== "en_produccion" && item.stage !== "aprobado" && !item.areaNotReady && !item.waitingClient && daysInStage(item, now) > STAGE_LATE_DAYS;
}

export function daysLabel(td: Td, n: number) {
  return n === 0 ? td("today") : n === 1 ? td("day1") : td("days", { n });
}

/** El paso siguiente de cada etapa (botón principal). */
export const NEXT_STEP: Partial<Record<ItemStage, "medido" | "aprobado">> = {
  por_medir: "medido",
  en_diseno: "aprobado",
};

/**
 * Sube archivos de un ítem: cada uno va directo del navegador a Drive (carpeta del proyecto → MEDIDAS o
 * PRESENTACION) y vuelve listo para anotarlo con la acción. Las fotos se achican antes de subir.
 */
export async function uploadItemFiles(
  projectId: string,
  picked: { file: File; kind: ItemFileKind }[],
): Promise<{ uploaded: UploadedFile[]; failed: { name: string; error: string }[] }> {
  const uploaded: UploadedFile[] = [];
  const failed: { name: string; error: string }[] = [];
  for (const p of picked) {
    const file = p.file.type.startsWith("image/") ? await shrinkImage(p.file) : p.file;
    const type = file.type || "application/octet-stream";
    const session = await startItemUploadAction(projectId, p.kind, file.name, type, file.size);
    if (!session.ok) {
      failed.push({ name: file.name, error: session.error });
      continue;
    }
    try {
      const res = await fetch(session.data, { method: "PUT", headers: { "Content-Type": type }, body: file });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json().catch(() => null)) as { id?: string } | null;
      if (!json?.id) throw new Error("Drive no devolvió el archivo");
      uploaded.push({ driveFileId: json.id, name: file.name, mimeType: file.type || null, sizeBytes: file.size, kind: p.kind });
    } catch (err) {
      failed.push({ name: file.name, error: err instanceof Error ? err.message : "Error" });
    }
  }
  return { uploaded, failed };
}

export const driveFile = (id: string, download = false) => `/api/drive/file/${id}${download ? "?download=1" : ""}`;

const NONE = "__none__";

/** Escoger la diseñadora de un ítem (o de un área) entre las del proyecto; «Sin asignar» la quita. */
export function DesignerSelect({
  value,
  options,
  onChange,
  disabled,
  placeholder,
  className,
  id,
  compact,
}: {
  value: string | null;
  options: DesignerOption[];
  onChange: (id: string | null) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  /** Pastilla chica con el ícono (encabezado de la ficha, como el responsable en ClickUp). */
  compact?: boolean;
}) {
  const { td } = useTd();
  const field = useField();
  const selected = value ? options.find((o) => o.id === value) : undefined;
  return (
    <Select value={value ?? (placeholder ? undefined : NONE)} onValueChange={(v) => onChange(v === NONE ? null : v)} disabled={disabled}>
      <SelectTrigger
        id={id ?? field?.id}
        aria-label={td("f_designer")}
        className={
          compact
            ? "h-auto w-auto gap-2 rounded-full border-transparent bg-transparent py-0.5 pr-1.5 pl-0.5 text-sm font-medium shadow-none hover:bg-card/70 [&_[data-slot=select-value]]:max-w-40"
            : (className ?? "w-full")
        }
      >
        {/* La opción elegida ya trae su foto (la muestra el valor); sin diseñadora, un círculo punteado. */}
        {compact && !selected && (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground">
            <UserRound className="size-3.5" />
          </span>
        )}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{td("unassigned")}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            <span className="flex items-center gap-2">
              <PersonAvatar name={o.name} photoUrl={o.photoPath ? photoUrl("employee-photos", o.photoPath, THUMB_WIDTH) : null} />
              {o.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** El nombre de la diseñadora del ítem, o «Sin asignar». */
export function designerName(td: Td, id: string | null, options: DesignerOption[]): string {
  return (id && options.find((o) => o.id === id)?.name) || td("unassigned");
}

/** Agrupa los ítems por área, en el orden en que aparece cada área. */
export function byArea<T extends Pick<ProjectItem, "area">>(items: T[]): { area: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const i of items) {
    const k = i.area.trim();
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  return [...groups.entries()].map(([area, list]) => ({ area, items: list }));
}

/**
 * Lo que una tarjeta de ítem dice además de la etapa: «✓ Hoja cargada» si el documento de la etapa ya está (solo
 * falta avanzar) y «Área no lista · visita 28-Nov».
 */
export function ItemCardNotes({ item }: { item: ProjectItem }) {
  const { lang, td } = useTd();
  const step = STAGE_STEP[item.stage];
  return (
    <>
      {step && hasStepFile(item, step) && (
        <span className="inline-flex items-center gap-1 font-medium text-primary">
          · <CircleCheck className="size-3" />
          {td("doc_ready", { doc: td(`doc_short_${step}`) })}
        </span>
      )}
      {item.needsPaint && (
        <span className="inline-flex items-center gap-1" title={td("needs_paint")}>
          · <PaintBucket className="size-3" />
          {td("paints_tag")}
        </span>
      )}
      {item.waitingClient && <span>· {td("waiting_client")}</span>}
      {item.areaNotReady && (
        <span>
          · {td("area_not_ready")}
          {item.nextVisit ? ` · ${td("visit_on", { date: formatDateCompact(lang, item.nextVisit) })}` : ""}
        </span>
      )}
    </>
  );
}

/** El ícono de cada cosa que lleva un ítem (además de la pintura). */
export const FEATURE_ICON: Record<ItemFeature, LucideIcon> = {
  led: Lightbulb,
  vidrio: Frame,
  metal: Anvil,
  tapiceria: Armchair,
  tirador: GripHorizontal,
};

/** Los íconos de lo que lleva un ítem (pintura, LED, vidrio, metal, tapicería, tirador), chicos, para su fila. */
export function ItemFeatureIcons({ item, td }: { item: Pick<ProjectItem, "needsPaint" | "features" | "colors">; td: Td }) {
  if (!item.needsPaint && item.features.length === 0) return null;
  return (
    <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
      {/* Pintura: el cuadrito del color ya escogido; sin color, el balde en naranja (falta definirlo). */}
      {item.needsPaint &&
        (item.colors.length > 0 ? (
          item.colors.slice(0, 2).map((c) => <ColorSwatch key={c.id} hex={c.hex} size="sm" title={c.name} className="size-3.5" />)
        ) : (
          <PaintBucket className="size-3.5 text-warning" aria-label={td("color_missing")} />
        ))}
      {item.features.map((f) => {
        const Icon = FEATURE_ICON[f];
        return <Icon key={f} className="size-3.5" aria-label={td(`feat_${f}`)} />;
      })}
    </span>
  );
}

/** El ícono de cada documento del ítem: cada paso se reconoce sin leer (medidas = regla, presentación, aprobada = sello). */
export const FILE_ICON: Record<ItemFileKind, { icon: LucideIcon; className: string }> = {
  medidas: { icon: Ruler, className: "text-muted-foreground" },
  presentacion: { icon: Presentation, className: "text-primary" },
  aprobada: { icon: BadgeCheck, className: "text-success" },
  foto: { icon: ImageIcon, className: "text-muted-foreground" },
};

/**
 * El recorrido del ítem en Diseño (Por medir → En diseño → Aprobado) con la etapa actual resaltada en su color: dice
 * dónde estás parado sin leer. Lo pasado lleva check; lo que viene, tenue.
 */
export function StageSteps({ stage, td, className }: { stage: ItemStage; td: Td; className?: string }) {
  const at = stage === "en_produccion" ? DESIGN_STAGES.length : DESIGN_STAGES.indexOf(stage);
  return (
    <ol className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs", className)} aria-label={td("stage_path")}>
      {DESIGN_STAGES.map((s, k) => {
        const { icon: Icon, tone } = STATUS[`item_${s}`];
        const done = k < at;
        const current = k === at;
        return (
          <li key={s} className="flex items-center gap-1.5">
            {k > 0 && <span className={cn("h-px w-4", done || current ? "bg-foreground/30" : "bg-border")} aria-hidden />}
            <span
              aria-current={current ? "step" : undefined}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5",
                current ? "font-semibold ring-1 ring-current" : done ? "text-muted-foreground" : "text-muted-foreground/60",
              )}
              style={current ? { color: TONE_COLOR[tone] } : undefined}
            >
              {done ? <CircleCheck className="size-3.5 text-success" /> : <Icon className="size-3.5" />}
              {stageLabel(td, s)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
