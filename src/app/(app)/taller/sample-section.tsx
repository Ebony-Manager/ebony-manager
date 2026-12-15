"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { Camera, CheckCircle2, RotateCcw, Share2, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { Field } from "@/components/shared/field";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/shared/status-badge";
import { isMatchSample, needsColorCode, type PaintSample, type VeneerType, type WorkOrder, type WorkOrderFile } from "@/types/taller";
import { SUPPLIER_CODE_EXAMPLE, normalizeSupplierCode } from "@/lib/colores/codes";
import { averageColorFromFile } from "@/lib/colores/palette";
import { ColorSwatch } from "@/components/shared/color-swatch";
import { deleteSampleAction, removeWorkOrderFileAction, setSampleCodeAction, setSampleHexAction, setSampleStatusAction } from "./actions";
import { driveThumb, uploadWorkOrderFiles, type Tt } from "./shared";
import { DriveFileLink } from "@/components/shared/drive-file-link";
import { renderSampleSheet, shareOrDownload } from "@/lib/colores/share-image";
import { formatDateCompact } from "@/lib/planilla/format";

/**
 * «Compartir»: la solicitud como imagen (proyecto, cada color con su cuadrito y código, fecha, notas) para mandarla
 * por WhatsApp a un proveedor. En el celular abre la hoja de compartir; en la computadora la descarga.
 */
export function ShareSamplesButton({ order, veneers, tt, lang }: { order: WorkOrder; veneers: VeneerType[]; tt: Tt; lang: "es" | "en" }) {
  const [busy, setBusy] = React.useState(false);
  async function share() {
    setBusy(true);
    try {
      const project = order.projectName ?? tt("share_no_project");
      const blob = await renderSampleSheet({
        brand: "Ebony Custom Woodwork",
        heading: tt("share_heading"),
        project,
        // ui-allow: imagen — la fecha va escrita dentro de la imagen que se manda, no en pantalla.
        due: order.dueDate ? tt("share_due", { date: formatDateCompact(lang, order.dueDate) }) : null,
        samples: order.samples.map((s) => ({
          name: s.name,
          hex: s.hex,
          detail: [tt(`sk_${s.kind}`), s.kind === "chapilla" ? veneers.find((v) => v.id === s.veneerTypeId)?.name : null, s.officialCode].filter(Boolean).join(" · "),
        })),
        notesLabel: tt("share_notes"),
        notes: order.notes,
      });
      const safe = project.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "muestras";
      const r = await shareOrDownload(blob, `muestras-${safe}.png`, `${tt("share_heading")} · ${project}`);
      if (r === "downloaded") toast.success(tt("share_downloaded"));
    } catch {
      toast.error(tt("share_error"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button size="sm" variant="outline" className="h-8" disabled={busy || order.samples.length === 0} onClick={() => void share()}>
      <Share2 className="size-3.5" />
      {tt("share_btn")}
    </Button>
  );
}

/** Cuántas muestras de la solicitud están listas. */
export const samplesDone = (order: WorkOrder) => order.samples.filter((s) => s.status === "listo").length;

/**
 * Las muestras de una solicitud en su ficha (como los ítems de un proyecto): cada una con su tipo, sus fotos de
 * referencia, lo que entrega el pintor (la foto terminada y, si es de paleta, el código oficial) y su propio estado.
 * Se marca lista una por una; una muestra lista ya se puede aprobar en Diseño. La solicitud queda lista sola.
 */
export function SampleSection({
  order,
  veneers,
  tt,
  busy,
  setBusy,
  canRemove,
  canAct,
}: {
  order: WorkOrder;
  veneers: VeneerType[];
  tt: Tt;
  busy: boolean;
  setBusy: (b: boolean) => void;
  /** Quien pidió la solicitud o un admin: puede quitar una muestra (si quedan otras). */
  canRemove: boolean;
  /** Puede mover la solicitud (asignado, quien la pidió o sin límite de categoría); si no, solo la ve. */
  canAct: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      {order.samples.map((s, i) => (
        <SampleCard
          key={s.id}
          index={i + 1}
          order={order}
          sample={s}
          veneers={veneers}
          tt={tt}
          busy={busy}
          setBusy={setBusy}
          canRemove={canRemove && order.samples.length > 1}
          canAct={canAct}
        />
      ))}
    </div>
  );
}

function SampleCard({
  index,
  order,
  sample,
  veneers,
  tt,
  busy,
  setBusy,
  canRemove,
  canAct,
}: {
  index: number;
  order: WorkOrder;
  sample: PaintSample;
  veneers: VeneerType[];
  tt: Tt;
  busy: boolean;
  setBusy: (b: boolean) => void;
  canRemove: boolean;
  canAct: boolean;
}) {
  const [code, setCode] = React.useState(sample.officialCode ?? "");
  const fileRef = React.useRef<HTMLInputElement>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- sigue al valor guardado cuando la pantalla se refresca.
  React.useEffect(() => setCode(sample.officialCode ?? ""), [sample.officialCode]);

  const refs = order.files.filter((f) => f.sampleId === sample.id && f.role === "referencia");
  const results = order.files.filter((f) => f.sampleId === sample.id && f.role === "resultado");
  const done = sample.status === "listo";
  const veneer = sample.kind === "chapilla" ? veneers.find((v) => v.id === sample.veneerTypeId)?.name : null;
  const matchCode = isMatchSample(sample.kind);
  // Igualar una chapilla o un acabado amaderado no tiene código del proveedor: se marca la casilla y no se pide.
  const [noCode, setNoCode] = React.useState(false);
  const wantsCode = needsColorCode(sample.kind) && !(matchCode && noCode);
  const codeDirty = code.trim() !== (sample.officialCode ?? "");
  // «Marcar lista» siempre se puede tocar: si falta algo, se marca en rojo justo eso (y se quita al completarlo).
  const [tried, setTried] = React.useState(false);
  const photoError = tried && results.length === 0 ? tt("err_result_photo") : undefined;
  // El código es el real del proveedor (WFOB.6501.1622): se pone en forma solo y si no cuadra, se marca.
  const norm = code.trim() ? normalizeSupplierCode(code) : "";
  const codeError =
    code.trim() && norm === null
      ? tt("err_code_format", { ex: SUPPLIER_CODE_EXAMPLE })
      : tried && wantsCode && !code.trim()
        ? tt(matchCode ? "err_match_code" : "err_official_code")
        : undefined;

  async function markDone() {
    if (results.length === 0 || (wantsCode && !code.trim()) || norm === null) return void setTried(true);
    // El código escrito y sin guardar se guarda en el mismo toque.
    if (codeDirty) {
      setBusy(true);
      const saved = await setSampleCodeAction(sample.id, code, order.projectId);
      setBusy(false);
      if (!saved.ok) return void toast.error(saved.error);
    }
    setTried(false);
    await setStatus("listo");
  }

  async function saveCode() {
    setBusy(true);
    const res = await setSampleCodeAction(sample.id, code, order.projectId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tt("code_saved"));
  }

  async function addResult(list: File[]) {
    if (list.length === 0) return;
    setBusy(true);
    const toastId = toast.loading(tt("uploading", { n: list.length }));
    const up = await uploadWorkOrderFiles(order.id, order.projectId, list, { sampleId: sample.id, role: "resultado" });
    toast.dismiss(toastId);
    setBusy(false);
    for (const f of up.failed) toast.error(tt("upload_failed", { name: f.name, error: f.error }), { duration: 8000 });
    if (up.done > 0) toast.success(tt("uploaded"));
    // El cuadrito de color sale de la foto terminada, salvo en las de paleta que ya lo traen de la tabla.
    const fromPalette = (sample.kind === "sherwin_williams" || sample.kind === "benjamin_moore") && !!sample.hex;
    if (up.done > 0 && !fromPalette && sample.kind !== "chapilla") {
      const hex = await averageColorFromFile(list[0]);
      if (hex) await setSampleHexAction(sample.id, hex, order.projectId);
    }
  }

  async function setStatus(status: "por_hacer" | "listo") {
    setBusy(true);
    const res = await setSampleStatusAction(sample.id, status, order.projectId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(status === "listo" ? tt("sample_marked_done") : tt("sample_reopened"));
  }

  async function removeSample() {
    setBusy(true);
    const res = await deleteSampleAction(sample.id, order.projectId);
    setBusy(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(tt("sample_removed"));
  }

  async function removeFile(f: WorkOrderFile) {
    setBusy(true);
    const res = await removeWorkOrderFileAction(f.id, order.projectId);
    setBusy(false);
    if (!res.ok) toast.error(res.error);
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <span className="text-xs text-muted-foreground">{index}.</span>
            {sample.hex && <ColorSwatch hex={sample.hex} title={sample.hex} />}
            <span className="min-w-0">{sample.name}</span>
          </p>
          <p className="text-xs text-muted-foreground">{[tt(`sk_${sample.kind}`), veneer].filter(Boolean).join(" · ")}</p>
        </div>
        <StatusBadge status={done ? "work_listo" : "work_por_hacer"}>{done ? tt("sample_done") : tt("status_por_hacer")}</StatusBadge>
      </div>

      {refs.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-muted-foreground">{tt("ref_photos")}</p>
          <Thumbs files={refs} removeLabel={tt("remove_file")} confirmLabel={tt("confirm_remove")} busy={busy} onRemove={canAct ? removeFile : undefined} />
        </div>
      )}

      <Field label={tt("result_photo")} required={!done} error={photoError}>
        <div className="flex flex-wrap items-center gap-2">
          <Thumbs files={results} removeLabel={tt("remove_file")} confirmLabel={tt("confirm_remove")} busy={busy} onRemove={canAct ? removeFile : undefined} />
          {results.length === 0 && !canAct && <span className="text-xs text-muted-foreground">—</span>}
          {canAct && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  void addResult(picked);
                }}
              />
              <Button
                size="sm"
                variant="outline"
                aria-invalid={!!photoError}
                className={cn("h-8 px-2 text-xs", photoError && "border-destructive text-destructive")}
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <Camera className="size-3.5" />
                {tt("add_result_photo")}
              </Button>
            </>
          )}
        </div>
      </Field>

      {needsColorCode(sample.kind) && !(matchCode && noCode) && (
        <Field
          label={tt(matchCode ? "match_code" : "official_code")}
          required={!done}
          error={codeError}
          hint={norm && norm !== code.trim() ? `${tt("code_saved_as")} ${norm}` : matchCode ? tt("match_code_hint") : undefined}
        >
          <div className="flex gap-2">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={SUPPLIER_CODE_EXAMPLE}
              className="h-9 font-mono"
              readOnly={!canAct}
              onKeyDown={(e) => {
                if (e.key === "Enter" && codeDirty) {
                  e.preventDefault();
                  void saveCode();
                }
              }}
            />
            {canAct && codeDirty && (
              <Button size="sm" className="h-9 shrink-0" disabled={busy} onClick={() => void saveCode()}>
                {tt("save")}
              </Button>
            )}
          </div>
        </Field>
      )}
      {matchCode && canAct && !done && !sample.officialCode && (
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={noCode}
            onChange={(e) => {
              setNoCode(e.target.checked);
              setCode("");
            }}
          />
          {tt("sample_no_code")}
        </label>
      )}

      {/* Su estado: lista con la foto (y el código si es de paleta). Una muestra lista ya se puede aprobar en Diseño. */}
      {canAct && (
      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
        {canRemove ? (
          <ConfirmButton icon={Trash2} className="text-muted-foreground" label={tt("remove_sample")} confirmLabel={tt("confirm_remove")} disabled={busy} onConfirm={() => void removeSample()} />
        ) : (
          <span />
        )}
        {done ? (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void setStatus("por_hacer")}>
            <RotateCcw className="size-3.5" />
            {tt("reopen")}
          </Button>
        ) : (
          <Button size="sm" disabled={busy} onClick={() => void markDone()}>
            <CheckCircle2 className="size-3.5" />
            {tt("sample_mark_done")}
          </Button>
        )}
      </div>
      )}
    </div>
  );
}

/** Miniaturas de fotos guardadas en Drive: tocar abre la foto completa; la X la quita (con confirmación). */
function Thumbs({ files, removeLabel, confirmLabel, busy, onRemove }: { files: WorkOrderFile[]; removeLabel: string; confirmLabel: string; busy: boolean; onRemove?: (f: WorkOrderFile) => void }) {
  if (files.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {files.map((f) => (
        <div key={f.id} className="relative">
          <DriveFileLink id={f.driveFileId} name={f.name} title={f.name} mimeType="image/jpeg" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- la foto pasa por la app (Drive privado) */}
            <img src={driveThumb(f.driveFileId)} alt={f.name} loading="lazy" className="size-20 rounded-md border border-border bg-muted object-cover" />
          </DriveFileLink>
          {onRemove && (
            <ConfirmButton
              iconOnly
              icon={X}
              label={removeLabel}
              confirmLabel={confirmLabel}
              disabled={busy}
              className="absolute -top-2 -right-2 size-6 rounded-full bg-card text-muted-foreground shadow"
              onConfirm={() => onRemove(f)}
            />
          )}
        </div>
      ))}
    </div>
  );
}
