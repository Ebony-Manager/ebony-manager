"use client";

import * as React from "react";

import { useLang } from "@/context/language-context";
import { strings, t } from "@/lib/i18n";
import { formatDateCompact } from "@/lib/planilla/format";
import { StatusBadge } from "@/components/shared/status-badge";
import { DriveFileLink } from "@/components/shared/drive-file-link";
import { deliveryState, type ReceptionDelivery, type ReceptionIssue, type ReceptionPhoto } from "@/types/recepcion";
import { driveThumb } from "../shared";
import { PhotoPicker as SharedPhotoPicker, type PickedPhoto } from "@/components/shared/photo-picker";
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

export type { PickedPhoto } from "@/components/shared/photo-picker";

/** Fotos de la recepción: van a la carpeta RECEPCION de la orden en Drive. */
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
  return (
    <SharedPhotoPicker
      value={value}
      onChange={onChange}
      startUpload={(name, type, size) => startReceptionUploadAction(supplierRowId, name, type, size)}
      addLabel={addLabel}
      uploadingLabel={rt("uploading")}
      removeLabel={rt("remove_photo")}
      invalid={invalid}
    />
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
