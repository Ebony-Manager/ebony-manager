"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ImagePlus, Loader2, X } from "lucide-react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { formatDateCompact } from "@/lib/planilla/format";
import { StatusBadge } from "@/components/shared/status-badge";
import { DriveFileLink } from "@/components/shared/drive-file-link";
import { deliveryState, type ReceptionDelivery, type ReceptionIssue, type ReceptionPhoto } from "@/types/recepcion";
import { driveThumb, shrinkImage } from "../shared";
import { startReceptionUploadAction } from "./actions";

export type Rt = (k: keyof typeof strings.recepcion, vars?: Record<string, string | number>) => string;

export function useRt() {
  const { lang } = useLang();
  const rt: Rt = React.useCallback(
    (k, vars) => {
      let s = t(lang, strings.recepcion[k]);
      for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
      return s;
    },
    [lang],
  );
  return { lang, rt };
}

export function DeliveryStateBadge({ delivery, rt }: { delivery: Pick<ReceptionDelivery, "reception" | "issues">; rt: Rt }) {
  const s = deliveryState(delivery);
  return <StatusBadge status={`reception_${s}`}>{rt(`state_${s}`)}</StatusBadge>;
}

/** Fotos ya guardadas: miniaturas que abren la foto dentro de la app. */
export function PhotoStrip({ photos }: { photos: ReceptionPhoto[] }) {
  if (!photos.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {photos.map((p) => (
        <DriveFileLink key={p.id} id={p.id} name={p.name} mimeType={p.mimeType ?? undefined} className="overflow-hidden rounded-md border border-border hover:bg-muted/40">
          {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de Drive vía la app. */}
          <img src={driveThumb(p.id)} alt={p.name} className="size-14 object-cover" loading="lazy" />
        </DriveFileLink>
      ))}
    </div>
  );
}

/** Una foto recién elegida: se sube a Drive al momento (así guardar es rápido). */
export interface PickedPhoto extends ReceptionPhoto {
  preview: string | null;
}

/**
 * Agregar fotos (cámara o galería): cada una se achica y se sube directo a Drive (carpeta RECEPCION de la orden).
 * Muestra las ya puestas con su «quitar».
 */
export function PhotoPicker({
  supplierRowId,
  value,
  onChange,
  addLabel,
  invalid = false,
  rt,
}: {
  supplierRowId: string;
  value: PickedPhoto[];
  onChange: (next: PickedPhoto[]) => void;
  addLabel: string;
  invalid?: boolean;
  rt: Rt;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(0);
  // Lo último que hay (las fotos se suben de a una y cada una se agrega a lo que ya estaba).
  const latest = React.useRef(value);
  React.useEffect(() => {
    latest.current = value;
  }, [value]);

  const upload = async (picked: File[]) => {
    setBusy((n) => n + picked.length);
    for (const original of picked) {
      try {
        const file = original.type.startsWith("image/") ? await shrinkImage(original) : original;
        const type = file.type || "application/octet-stream";
        const session = await startReceptionUploadAction(supplierRowId, file.name, type, file.size);
        if (!session.ok) throw new Error(session.error);
        const res = await fetch(session.data, { method: "PUT", headers: { "Content-Type": type }, body: file });
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json().catch(() => null)) as { id?: string } | null;
        if (!json?.id) throw new Error("Drive no devolvió el archivo");
        const next = [...latest.current, { id: json.id, name: file.name, mimeType: type, preview: URL.createObjectURL(file) }];
        latest.current = next;
        onChange(next);
      } catch (err) {
        toast.error(`${original.name}: ${err instanceof Error ? err.message : "Error"}`, { duration: 8000 });
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {value.map((p) => (
        <div key={p.id} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local de la foto recién tomada. */}
          <img src={p.preview ?? driveThumb(p.id)} alt={p.name} className="size-16 rounded-md border border-border object-cover" />
          <button
            type="button"
            aria-label={rt("remove_photo")}
            onClick={() => onChange(value.filter((x) => x.id !== p.id))}
            className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void upload(files);
        }}
      />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        // ui-allow: foto (botón de agregar foto)
        className={`flex size-16 flex-col items-center justify-center gap-0.5 rounded-md border border-dashed text-center text-[10px] leading-tight text-muted-foreground hover:bg-muted/40 ${invalid ? "border-destructive" : "border-border"}`}
      >
        {busy > 0 ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
        {busy > 0 ? rt("uploading") : addLabel}
      </button>
    </div>
  );
}

/** Un problema (falta o dañada): qué pieza, fotos, su estado y quién hizo qué. Las acciones van a la derecha. */
export function IssueCard({ issue, rt, actions }: { issue: ReceptionIssue; rt: Rt; actions?: React.ReactNode }) {
  const { lang } = useLang();
  const when = (d: string | null) => (d ? formatDateCompact(lang, d.slice(0, 10)) : "");
  const done = issue.status === "resuelta";
  return (
    <div className={`flex flex-col gap-2 rounded-lg border border-border p-3 ${done ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">{rt(`kind_${issue.kind}`)}</p>
          <p className="text-sm text-foreground">{issue.description}</p>
        </div>
        <StatusBadge status={`issue_${issue.status}`}>{rt(`issue_${issue.status}`)}</StatusBadge>
      </div>
      <PhotoStrip photos={issue.photos} />
      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        <span>{rt("reported_by", { name: issue.createdByName ?? "—", date: when(issue.createdAt) })}</span>
        {issue.claimedAt && <span>{rt("claimed_by", { name: issue.claimedByName ?? "—", date: when(issue.claimedAt) })}</span>}
        {issue.resolvedAt && (
          <span>
            {rt("resolved_by", { name: issue.resolvedByName ?? "—", date: when(issue.resolvedAt) })}
            {issue.resolutionNote ? ` · ${issue.resolutionNote}` : ""}
          </span>
        )}
      </div>
      {actions && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
    </div>
  );
}
