"use client";

import * as React from "react";
import { ArrowLeft, Check, Paintbrush, PencilLine, History } from "lucide-react";

import type { ItemColor, ItemColorEntry, KnownColor, ProjectColorSample } from "@/types/diseno";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchInput } from "@/components/shared/search-input";
import { Field } from "@/components/shared/field";
import { ColorSwatch } from "@/components/shared/color-swatch";
import { useDiscardGuard } from "@/components/shared/discard-guard";
import { EmptyState } from "@/components/shared/page-header";
import { LoadingBlock } from "@/components/shared/loading-block";
import { ListGroupHeader } from "@/components/shared/list-group-header";
import { StatusBadge } from "@/components/shared/status-badge";
import type { StatusKey } from "@/lib/ui/status";
import { useFormErrors } from "@/lib/ui/use-form-errors";
import { SUPPLIER_CODE_EXAMPLE, colorLabel, familyOfCode, normalizeSupplierCode } from "@/lib/colores/codes";
import { normalizeSearchText } from "@/lib/search";
import { cn } from "@/lib/utils";
import { getKnownColorsAction, getProjectColorSamplesAction } from "./actions";
import { useTd } from "./shared";

/** Para buscar por código sin importar puntos, guiones ni espacios («65011622» encuentra 6501.1622). */
const compact = (s: string) => normalizeSearchText(s).replace(/[\s.\-·]/g, "");

const SAMPLE_STATUS = ["por_hacer", "en_proceso", "listo"] as const;

/** Dónde va el color (sugerencias; se puede escribir otra). Vacío = todo el mueble. */
const LOCATION_KEYS = ["color_loc_puertas", "color_loc_estructura", "color_loc_interior", "color_loc_gavetas", "color_loc_tope"] as const;

/**
 * Elegir el color de un ítem. Primero, las muestras de pintura de este proyecto (se escoge la aprobada; si aún está
 * en el taller, el código llega solo cuando el pintor la marca lista). Debajo, los colores ya usados en otros
 * proyectos. Y como último recurso, escribirlo a mano con el código en el formato de su tipo.
 * Las muestras se piden en Taller, no aquí.
 */
export function ColorPicker({
  open,
  title,
  projectId,
  current,
  onClose,
  onPick,
  onRemove,
}: {
  open: boolean;
  title: string;
  projectId: string;
  /** El color que se cambia (null = agregar uno). */
  current: ItemColorEntry | null;
  onClose: () => void;
  /** Guarda el color con dónde va (null = todo el mueble). */
  onPick: (color: ItemColor, location: string | null) => Promise<void>;
  /** Quitar el color que se cambia. */
  onRemove?: () => Promise<void>;
}) {
  const { td } = useTd();
  const [manual, setManual] = React.useState(false);
  const [location, setLocation] = React.useState("");
  const [samples, setSamples] = React.useState<ProjectColorSample[] | null>(null);
  const [known, setKnown] = React.useState<KnownColor[] | null>(null);
  const [query, setQuery] = React.useState("");
  // Sin código: chapilla o «según muestra» (lo demás lleva el código real del proveedor).
  const [noCode, setNoCode] = React.useState(false);
  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { error, validate, clear, reset } = useFormErrors<"name" | "code">();
  // Solo escribir a mano tiene algo que perder.
  const { requestClose, dialog: discardDialog } = useDiscardGuard(
    () => (manual && !!(name.trim() || code.trim())) || location.trim() !== (current?.location ?? ""),
    onClose,
  );

  /* eslint-disable react-hooks/set-state-in-effect -- al abrir: limpio, con las muestras y los colores. */
  React.useEffect(() => {
    if (!open) return;
    setManual(false);
    setLocation(current?.location ?? "");
    setQuery("");
    setName("");
    setCode("");
    setNoCode(false);
    setSaving(false);
    setSamples(null);
    reset();
    let alive = true;
    void getProjectColorSamplesAction(projectId).then((res) => alive && setSamples(res.ok ? res.data : []));
    void getKnownColorsAction().then((res) => alive && setKnown(res.ok ? res.data : []));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir.
  }, [open, projectId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const q = compact(query);
  const list = (known ?? []).filter((c) => !q || compact(`${c.name} ${c.code ?? ""}`).includes(q));
  const norm = noCode ? "" : code.trim() ? normalizeSupplierCode(code) : null;
  // Ese código ya está en el catálogo: mejor escogerlo de ahí (con su nombre oficial).
  const inCatalog = norm ? (known ?? []).find((c) => c.code === norm) : undefined;

  async function pick(c: ItemColor) {
    setSaving(true);
    await onPick(c, location.trim() || null);
    setSaving(false);
  }

  async function remove() {
    if (!onRemove) return;
    setSaving(true);
    await onRemove();
    setSaving(false);
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault();
    if (
      !validate([
        ["name", !name.trim(), td("color_name_required")],
        ["code", !noCode && (!code.trim() || norm === null), td("color_code_invalid", { ex: SUPPLIER_CODE_EXAMPLE })],
      ])
    )
      return;
    await pick({ name: name.trim(), code: norm || null, family: noCode ? "chapilla" : familyOfCode(norm || null) });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && void requestClose()}>
      {/* Sin enfocar «Dónde va» al abrir: en el teléfono saltaba el teclado antes de escoger el color. */}
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{td("color_title")}</DialogTitle>
          <DialogDescription>{current ? `${title} · ${td("color_now")}: ${colorLabel(current)}` : title}</DialogDescription>
        </DialogHeader>

        {/* Dónde va: un mueble puede llevar varios colores (vacío = todo el mueble). */}
        <Field label={td("color_location")} hint={td("color_location_hint")}>
          <div className="flex flex-col gap-2">
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={td("color_loc_all")} />
            <div className="flex flex-wrap gap-1.5">
              {LOCATION_KEYS.map((k) => (
                <Button
                  key={k}
                  type="button"
                  size="sm"
                  variant={location.trim().toLowerCase() === td(k).toLowerCase() ? "secondary" : "outline"}
                  className="h-7 px-2 text-xs"
                  onClick={() => setLocation(td(k))}
                >
                  {td(k)}
                </Button>
              ))}
            </div>
          </div>
        </Field>

        {manual ? (
          <form className="flex flex-col gap-3" onSubmit={submitNew} noValidate>
            <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setManual(false)}>
              <ArrowLeft />
              {td("color_back")}
            </Button>
            <Field label={td("color_name")} required error={error("name")}>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clear("name");
                }}
                placeholder={td("color_name_ph")}
                autoFocus
              />
            </Field>
            {!noCode && (
              <Field
                label={td("color_code")}
                required
                error={error("code")}
                hint={norm ? `${td("color_code_saved_as")} ${norm}` : `${td("color_code_example")} ${SUPPLIER_CODE_EXAMPLE}`}
              >
                <Input
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    clear("code");
                  }}
                  className="font-mono"
                  placeholder={SUPPLIER_CODE_EXAMPLE}
                />
              </Field>
            )}
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={noCode}
                onChange={(e) => {
                  setNoCode(e.target.checked);
                  clear("code");
                }}
              />
              {td("color_no_code")}
            </label>
            {inCatalog && (
              <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
                {td("color_in_catalog", { code: inCatalog.code ?? "", name: inCatalog.name })}{" "}
                <button type="button" className="font-medium underline" onClick={() => void pick({ name: inCatalog.name, code: inCatalog.code, family: inCatalog.family })}>
                  {td("color_use_catalog")}
                </button>
              </p>
            )}
            <Button type="submit" disabled={saving}>
              {td("color_use")}
            </Button>
          </form>
        ) : (
          <div className="flex flex-col gap-5">
            {/* 1. Las muestras de este proyecto: lo primero. */}
            <section className="flex flex-col gap-2">
              <ListGroupHeader title={td("color_samples")} icon={Paintbrush} count={samples?.length} />
              {samples === null ? (
                <LoadingBlock />
              ) : samples.length === 0 ? (
                <p className="text-sm text-muted-foreground">{td("color_samples_none")}</p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">{td("color_samples_which")}</p>
                  <ul className="flex flex-col gap-2">
                    {samples.map((s) => {
                      const chosen = current?.sampleId === s.id;
                      // Solo una muestra lista se puede aprobar (lista no es lo mismo que aprobada: aprobarla es escogerla aquí).
                      const ready = s.status === "listo";
                      const status: (typeof SAMPLE_STATUS)[number] = (SAMPLE_STATUS as readonly string[]).includes(s.status) ? (s.status as (typeof SAMPLE_STATUS)[number]) : "por_hacer";
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            disabled={saving || !ready}
                            onClick={() => void pick({ name: s.name, code: s.code, family: s.family, sampleId: s.id })}
                            className={cn(
                              "flex w-full items-center gap-3 rounded-lg border p-2 text-left text-sm",
                              ready ? "hover:bg-muted/50" : "cursor-not-allowed opacity-60",
                              chosen ? "border-primary bg-primary/5" : "border-border",
                            )}
                          >
                            {s.photoFileId ? (
                              // eslint-disable-next-line @next/next/no-img-element -- miniatura de Drive por la app.
                              <img src={`/api/drive/file/${s.photoFileId}?thumb=1`} alt={s.name} loading="lazy" className="size-14 shrink-0 rounded-md border border-border bg-muted object-cover" />
                            ) : (
                              <span className="flex size-14 shrink-0 items-center justify-center rounded-md border border-border bg-muted">
                                <Paintbrush className="size-5 text-muted-foreground" />
                              </span>
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 font-medium text-foreground">
                                <ColorSwatch hex={s.hex} />
                                <span className="truncate">{s.name}</span>
                              </span>
                              <span className="block font-mono text-xs text-muted-foreground">
                                {s.code ?? (s.family === "chapilla" ? td("color_family_chapilla") : ready ? td("color_sample_no_code") : td("color_sample_code_later"))}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-1.5">
                                <StatusBadge status={`work_${status}` as StatusKey}>{td(`color_sample_${status}`)}</StatusBadge>
                                {chosen ? (
                                  <span className="text-xs font-medium text-primary">{td("color_sample_approved")}</span>
                                ) : !ready ? (
                                  <span className="text-xs text-muted-foreground">{td("color_sample_not_ready")}</span>
                                ) : (
                                  s.items > 0 && <span className="text-xs text-muted-foreground">{s.items === 1 ? td("color_sample_items_1") : td("color_sample_items", { n: s.items })}</span>
                                )}
                              </span>
                            </span>
                            {chosen && <Check className="size-5 shrink-0 text-primary" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>

            {/* 2. Los colores ya usados (otros ítems y muestras de otros proyectos). */}
            <section className="flex flex-col gap-2">
              <ListGroupHeader title={td("color_known")} icon={History} />
              <SearchInput value={query} onChange={setQuery} placeholder={td("color_search_ph")} />
              {known === null ? (
                <LoadingBlock />
              ) : list.length === 0 ? (
                <EmptyState>{known.length === 0 ? td("color_none_yet") : td("color_no_match")}</EmptyState>
              ) : (
                <ul className="flex max-h-[35vh] flex-col overflow-y-auto rounded-lg border border-border">
                  {list.map((c) => (
                    <li key={`${c.name}|${c.code ?? ""}`} className="border-b border-border last:border-0">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void pick({ name: c.name, code: c.code, family: c.family })}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50"
                      >
                        <ColorSwatch hex={c.hex} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-foreground">{c.name}</span>
                          {c.code && <span className="block font-mono text-xs text-muted-foreground">{c.code}</span>}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {c.fromSamples && c.projects <= 1 ? td("color_from_sample") : c.projects === 1 ? td("color_used_in_1") : td("color_used_in", { n: c.projects })}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 3. Último recurso. */}
            <Button type="button" variant="link" size="sm" className="self-start px-0" onClick={() => setManual(true)}>
              <PencilLine />
              {td("color_manual")}
            </Button>
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          {current && onRemove ? (
            <Button type="button" variant="ghost" disabled={saving} onClick={() => void remove()}>
              {td("color_clear")}
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" variant="outline" onClick={() => void requestClose()}>
            {td("cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {discardDialog}
    </Dialog>
  );
}
