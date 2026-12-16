"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { ImagePlus, Palette, Plus, Settings2, Trash2, TriangleAlert, X } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/shared/field";
import { FormSection } from "@/components/shared/form-section";
import { useDiscardGuard, useFormBaseline } from "@/components/shared/discard-guard";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { ICON } from "@/lib/ui/concepts";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { nextSampleSaturday } from "@/lib/taller/sample-date";
import { SearchPicker } from "@/app/(app)/contratistas/search-picker";
import { isGenericColorName, paletteCodeIn } from "@/lib/colores/codes";
import { loadPalette, matchPalette, searchPalette, type PaletteColor } from "@/lib/colores/palette";
import { ColorSwatch } from "@/components/shared/color-swatch";
import { PAINT_SAMPLE_KINDS, isMatchSample, type PaintSampleKind, type TallerPainter, type TallerProject, type VeneerType, type WorkOrder } from "@/types/taller";
import { priorColorUsesAction, saveSampleRequestAction } from "./actions";
import type { PriorColorUse } from "@/services/taller";
import { formatDateCompact } from "@/lib/planilla/format";
import { uploadWorkOrderFiles, useTt } from "./shared";
import { PaintersView } from "./painters-view";

interface Line {
  key: string;
  id: string | null;
  name: string;
  kind: PaintSampleKind;
  veneerTypeId: string | null;
  /** Fotos de referencia nuevas (se suben al guardar). */
  photos: File[];
  /** El color de la paleta escogido (SW/BM); undefined = no se tocó. */
  hex?: string | null;
}

const newLine = (): Line => ({ key: crypto.randomUUID(), id: null, name: "", kind: "sherwin_williams", veneerTypeId: null, photos: [] });

/**
 * Pedir (o editar) una muestra de pintura: proyecto, para cuándo (el sábado que toca; se puede cambiar), el pintor
 * del turno (marcado; se puede cambiar), notas y una o varias muestras con su nombre, tipo, chapilla y fotos de
 * referencia. Al crearla, al pintor le llega un correo.
 */
export function SampleRequestDialog({
  open,
  onOpenChange,
  order,
  painters,
  veneers,
  projects,
  defaultProjectId,
  canConfigure = false,
  canRemoveSamples = true,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: WorkOrder | null;
  painters: TallerPainter[];
  veneers: VeneerType[];
  projects: TallerProject[];
  defaultProjectId?: string | null;
  /** Admin: atajo a la configuración del formulario (pintores del turno y chapillas), la misma de Settings → Formularios. */
  canConfigure?: boolean;
  /** Al editar: quitar una muestra que ya existía (solo quien la pidió o un admin). */
  canRemoveSamples?: boolean;
  onSaved?: (id: string) => void;
}) {
  const { tt } = useTt();
  const [projectId, setProjectId] = React.useState<string | null>(null);
  const [contractorId, setContractorId] = React.useState<string | null>(null);
  const [dueDate, setDueDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<Line[]>([newLine()]);
  const [saving, setSaving] = React.useState(false);
  const [configOpen, setConfigOpen] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"project" | "samples">();

  const snapshot = () =>
    JSON.stringify([projectId, contractorId, dueDate, notes, lines.map((l) => [l.name, l.kind, l.veneerTypeId, l.photos.length])]);
  const { isDirty, markSeeded } = useFormBaseline(snapshot);

  // Los pintores cambian si se configura el formulario con la solicitud abierta: eso no debe borrar lo escrito.
  const paintersRef = React.useRef(painters);
  React.useEffect(() => {
    paintersRef.current = painters;
  }, [painters]);

  /* eslint-disable react-hooks/set-state-in-effect -- (re)siembra al abrir. */
  React.useEffect(() => {
    if (!open) return;
    reset();
    setProjectId(order ? order.projectId : (defaultProjectId ?? null));
    setContractorId(order ? order.assigneeContractorId : (paintersRef.current.find((p) => p.turnRank === 1)?.contractorId ?? null));
    setDueDate(order ? (order.dueDate ?? "") : nextSampleSaturday(todayInPanama()));
    setNotes(order?.notes ?? "");
    setLines(
      order && order.samples.length
        ? order.samples.map((x) => ({ key: x.id, id: x.id, name: x.name, kind: x.kind, veneerTypeId: x.veneerTypeId, photos: [], hex: x.hex }))
        : [newLine()],
    );
    markSeeded();
    // Solo al abrir o al cambiar de solicitud: un refresco de la pantalla no debe borrar lo escrito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order?.id, defaultProjectId, reset, markSeeded]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const { requestClose, dialog: discardDialog } = useDiscardGuard(isDirty, () => onOpenChange(false));

  const painter = painters.find((p) => p.contractorId === contractorId);
  const project = projects.find((p) => p.id === projectId);
  const activeVeneers = veneers.filter((v) => v.active);
  const setLine = (key: string, patch: Partial<Line>) => {
    setLines((cur) => cur.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    clear("samples");
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const named = lines.filter((l) => l.name.trim());
    if (
      !validate([
        ["project", !projectId, tt("err_project")],
        ["samples", named.length === 0, tt("err_samples")],
        ["samples", named.some((l) => l.kind === "chapilla" && !l.veneerTypeId), tt("err_veneer")],
        // Igualar una pieza del cliente: no hay paleta, así que el nombre tiene que decir qué color es, y va su foto.
        ["samples", named.some((l) => isMatchSample(l.kind) && isGenericColorName(l.name)), tt("err_match_name")],
        ["samples", named.some((l) => isMatchSample(l.kind) && !l.id && l.photos.length === 0), tt("err_match_photo")],
      ])
    )
      return;
    setSaving(true);
    const res = await saveSampleRequestAction(
      order?.id ?? null,
      { projectId, contractorId, dueDate: dueDate || null, notes, samples: named.map((l) => ({ id: l.id, name: l.name, kind: l.kind, veneerTypeId: l.veneerTypeId, hex: l.hex })) },
      order ? { projectId: order.projectId, contractorId: order.assigneeContractorId } : undefined,
    );
    if (!res.ok) {
      setSaving(false);
      return void toast.error(res.error);
    }
    // Las fotos de referencia de las muestras nuevas (en el mismo orden en que se guardaron).
    const newLines = named.filter((l) => !l.id);
    for (const [i, l] of newLines.entries()) {
      const sampleId = res.data.newSampleIds[i];
      if (!sampleId || l.photos.length === 0) continue;
      const up = await uploadWorkOrderFiles(res.data.id, projectId, l.photos, { sampleId, role: "referencia" });
      for (const f of up.failed) toast.error(tt("upload_failed", { name: f.name, error: f.error }), { duration: 8000 });
    }
    setSaving(false);
    if (res.data.emailWarning) toast(tt("email_warning", { error: res.data.emailWarning }), { duration: 8000 });
    toast.success(order ? tt("saved") : tt("created"));
    onOpenChange(false);
    onSaved?.(res.data.id);
  }

  const kindLabel = (k: PaintSampleKind) => tt(`sk_${k}`);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && void requestClose()}>
      <DialogContent className="max-h-[90vh] max-w-[min(95vw,40rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{order ? order.title : tt("new_sample_title")}</DialogTitle>
          <div className="flex items-center justify-between gap-2">
            <DialogDescription>{tt("kind_muestra")}</DialogDescription>
            {canConfigure && (
              <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setConfigOpen(true)}>
                <Settings2 className="size-3.5" />
                {tt("configure")}
              </Button>
            )}
          </div>
        </DialogHeader>

        <form className="flex flex-col gap-4" onSubmit={onSubmit}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={tt("f_project")} icon={ICON.project} required error={error("project")}>
              <SearchPicker
                triggerLabel={project?.name ?? tt("pick_project")}
                searchPlaceholder={tt("search_project")}
                emptyText={tt("no_results")}
                groups={[{ options: projects.filter((p) => p.active || p.id === projectId).map((p) => ({ id: p.id, label: p.name })) }]}
                onSelect={(id) => {
                  setProjectId(id);
                  clear("project");
                }}
              />
            </Field>
            <Field label={tt("f_painter")} icon={ICON.owner} hint={painter && !painter.hasEmail ? tt("painter_no_email") : undefined}>
              <SearchPicker
                triggerLabel={painter ? `${painter.name}${painter.turnRank === 1 ? ` · ${tt("painter_turn")}` : ""}` : tt("no_painter")}
                searchPlaceholder={tt("f_painter")}
                emptyText={tt("no_results")}
                noneLabel={tt("no_painter")}
                groups={[{ options: painters.map((p) => ({ id: p.contractorId, label: p.turnRank === 1 ? `${p.name} · ${tt("painter_turn")}` : p.name })) }]}
                onSelect={setContractorId}
              />
            </Field>
            <Field label={tt("f_due")} icon={ICON.date} hint={order ? undefined : tt("f_due_sample_hint")}>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          </div>

          <FormSection icon={Palette} title={tt("samples")} error={error("samples")}>
            <div className="flex flex-col gap-3">
              {lines.map((l, i) => (
                <div key={l.key} className="flex flex-col gap-3 rounded-lg border border-border p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-2 text-xs font-semibold text-muted-foreground">{i + 1}</span>
                    <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label={tt("sample_name")} required hint={paletteBrand(l.kind) ? tt("sample_name_palette_hint") : undefined}>
                        {paletteBrand(l.kind) ? (
                          <PaletteNameInput
                            value={l.name}
                            hex={l.hex ?? null}
                            brand={paletteBrand(l.kind)!}
                            placeholder={tt("sample_name_ph")}
                            onChange={(name, hex) => setLine(l.key, { name, hex })}
                          />
                        ) : (
                          <Input value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} placeholder={isMatchSample(l.kind) ? tt("sample_name_ph_igualar") : tt("sample_name_ph")} />
                        )}
                      </Field>
                      <Field label={tt("sample_kind")} hint={isMatchSample(l.kind) ? tt("sk_igualar_hint") : undefined}>
                        <Select value={l.kind} onValueChange={(v) => setLine(l.key, { kind: v as PaintSampleKind })}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {PAINT_SAMPLE_KINDS.map((k) => (
                              <SelectItem key={k} value={k}>
                                {kindLabel(k)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                      {l.kind === "chapilla" && (
                        <Field label={tt("veneer_type")} required>
                          <Select value={l.veneerTypeId ?? ""} onValueChange={(v) => setLine(l.key, { veneerTypeId: v })}>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder={tt("pick_veneer")} />
                            </SelectTrigger>
                            <SelectContent>
                              {activeVeneers.map((v) => (
                                <SelectItem key={v.id} value={v.id}>
                                  {v.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                      )}
                      {/* Dentro de la columna de los campos: alineado con ellos (Carlos, 16 dic). */}
                      {!l.id && (
                        <div className="sm:col-span-2 empty:hidden">
                          <PriorUseWarning name={l.name} excludeWorkOrderId={order?.id ?? null} />
                        </div>
                      )}
                    </div>
                    {lines.length > 1 && (!l.id || canRemoveSamples) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                        title={tt("remove_sample")}
                        onClick={() => setLines((cur) => cur.filter((x) => x.key !== l.key))}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                  {!l.id && <PhotoPicker files={l.photos} onChange={(photos) => setLine(l.key, { photos })} required={isMatchSample(l.kind)} label={tt("ref_photos")} addLabel={tt("add_photos")} removeLabel={tt("remove_file")} />}
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setLines((cur) => [...cur, newLine()])}>
                <Plus className="size-3.5" />
                {tt("add_sample")}
              </Button>
            </div>
          </FormSection>

          <Field label={tt("f_notes")}>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </Field>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => void requestClose()} disabled={saving}>
              {tt("cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? tt("saving") : order ? tt("save") : tt("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {discardDialog}
      {canConfigure && (
        // ui-allow: sin-campos (cada cambio se guarda al tocarlo; no hay nada que descartar)
        <Dialog open={configOpen} onOpenChange={setConfigOpen}>
          <DialogContent className="max-h-[90vh] max-w-[min(95vw,52rem)] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{tt("configure_samples_title")}</DialogTitle>
              <DialogDescription>{tt("form_samples_note")}</DialogDescription>
            </DialogHeader>
            <PaintersView painters={painters} veneers={veneers} />
          </DialogContent>
        </Dialog>
      )}
    </Dialog>
  );
}

/** Elegir fotos (de la cámara o la galería) con su vista previa y una X para quitarlas. */
function PhotoPicker({ files, onChange, label, addLabel, removeLabel, required = false }: { files: File[]; onChange: (files: File[]) => void; label: string; addLabel: string; removeLabel: string; required?: boolean }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const urls = React.useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  React.useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        {label}
        {required && (
          <span className="text-destructive" aria-hidden>
            {" "}
            *
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {urls.map((u, i) => (
          <div key={u} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob) */}
            <img src={u} alt="" className="size-16 rounded-md border border-border object-cover" />
            <button
              type="button"
              aria-label={removeLabel}
              title={removeLabel}
              onClick={() => onChange(files.filter((_, j) => j !== i))}
              className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-card text-muted-foreground shadow"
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
            onChange([...files, ...Array.from(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        {/* ui-allow: foto (botón de agregar foto) */}
        <button
          type="button"
          onClick={() => ref.current?.click()}
          className="flex size-16 flex-col items-center justify-center gap-0.5 rounded-md border border-dashed border-border text-[10px] text-muted-foreground hover:bg-muted/40"
        >
          <ImagePlus className="size-4" />
          {addLabel}
        </button>
      </div>
    </div>
  );
}

/** De qué paleta es una muestra (SW o BM), para buscar en la tabla mientras se escribe. */
function paletteBrand(kind: PaintSampleKind): "SW" | "BM" | null {
  return kind === "sherwin_williams" ? "SW" : kind === "benjamin_moore" ? "BM" : null;
}

/**
 * El nombre de una muestra de paleta: se escribe el código o el nombre («7029», «agreeable») y salen los colores de la
 * tabla con su cuadrito; al tocar uno queda «Agreeable Gray (SW 7029)» con su color. Escribir a mano sigue sirviendo
 * (un código que no esté en la tabla queda sin cuadrito).
 */
function PaletteNameInput({
  value,
  hex,
  brand,
  placeholder,
  onChange,
}: {
  value: string;
  hex: string | null;
  brand: "SW" | "BM";
  placeholder: string;
  onChange: (name: string, hex: string | null) => void;
}) {
  const [palette, setPalette] = React.useState<PaletteColor[]>([]);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    void loadPalette().then((p) => alive && setPalette(p));
    return () => {
      alive = false;
    };
  }, []);
  const hits = open ? searchPalette(palette, value, brand) : [];
  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        {hex && <ColorSwatch hex={hex} size="md" />}
        <Input
          value={value}
          onChange={(e) => {
            onChange(e.target.value, null);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 150);
            // Escrito sin escoger de la lista («SW 6082»): si se reconoce el color, queda con su cuadrito.
            if (!hex && value.trim()) {
              const m = matchPalette(palette, value, brand);
              if (m) onChange(value, m.h);
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
        />
      </div>
      {hits.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-border bg-popover py-1 shadow-md">
          {hits.map((p) => (
            <li key={p.c}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  // Si lo escrito es el nombre completo y la tabla lo trae corto («Crisp»), se queda lo escrito.
                  const typed = value.trim();
                  const keep = typed.length > p.n.length && typed.toLowerCase().startsWith(p.n.toLowerCase()) && !/\d/.test(typed);
                  onChange(`${keep ? typed : p.n} (${p.c})`, p.h);
                  setOpen(false);
                }}
              >
                <ColorSwatch hex={p.h} />
                <span className="min-w-0 flex-1 truncate">{p.n}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{p.c}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Aviso al escribir el color: si ese código ya se hizo como muestra o se usó en una obra, que lo busquen antes de
 * mandar a hacer pintura otra vez. No frena el guardar: solo avisa.
 */
function PriorUseWarning({ name, excludeWorkOrderId }: { name: string; excludeWorkOrderId: string | null }) {
  const { lang, tt } = useTt();
  const code = paletteCodeIn(name);
  const [found, setFound] = React.useState<{ code: string; uses: PriorColorUse[] } | null>(null);
  React.useEffect(() => {
    if (!code) return;
    let live = true;
    const id = window.setTimeout(() => {
      void priorColorUsesAction(code, excludeWorkOrderId).then((uses) => live && setFound({ code, uses }));
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [code, excludeWorkOrderId]);
  if (!code || found?.code !== code || found.uses.length === 0) return null;
  const samples = found.uses.filter((u) => u.source === "muestra");
  const projects = found.uses.filter((u) => u.source === "proyecto");
  const when = (d: string | null) => (d ? ` · ${formatDateCompact(lang, d)}` : "");
  return (
    <div className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm text-foreground">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{tt("prior_title", { code })}</p>
        <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
          {samples.map((u, i) => (
            <li key={`m${i}`}>
              {tt(u.status === "listo" ? "prior_sample_done" : "prior_sample_pending", { project: u.projectName ?? tt("share_no_project") })}
              {when(u.usedOn)}
            </li>
          ))}
          {projects.map((u, i) => (
            <li key={`p${i}`}>
              {tt("prior_used", { project: u.projectName ?? "—" })}
              {u.piece ? ` (${u.piece})` : ""}
              {when(u.usedOn)}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs">{tt("prior_hint")}</p>
      </div>
    </div>
  );
}
