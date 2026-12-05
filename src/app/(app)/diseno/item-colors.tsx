"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { BadgeCheck, PaintBucket, Pencil, Plus } from "lucide-react";

import type { ItemColor, ItemColorEntry } from "@/types/diseno";
import { Button } from "@/components/ui/button";
import { ColorSwatch } from "@/components/shared/color-swatch";
import { colorLabel } from "@/lib/colores/codes";
import { ColorPicker } from "./color-picker";
import { deleteItemColorAction, saveItemColorAction } from "./actions";
import { useTd } from "./shared";

/**
 * Los colores de un ítem (un mueble puede ser multicolor): cada uno con dónde va y, si salió de una muestra
 * aprobada, la marca. Tocar uno lo cambia; «Agregar color» suma otro. Se usa en la ficha del ítem y en la orden
 * de producción (que toma de aquí su color).
 */
export function ItemColors({
  projectId,
  itemId,
  itemName,
  colors,
  fallback,
  disabled,
  onChanged,
  compact,
}: {
  projectId: string;
  itemId: string;
  itemName: string;
  colors: ItemColorEntry[];
  /** Texto anterior (órdenes de antes de los colores por ítem), si no hay colores. */
  fallback?: string | null;
  disabled?: boolean;
  onChanged?: () => void;
  /** En una fila de cajitas (la ficha del ítem): cada color como cajita y, sin color, «Falta el color» en naranja. */
  compact?: boolean;
}) {
  const { td } = useTd();
  // null = cerrado; "new" = agregar; un color = cambiarlo.
  const [editing, setEditing] = React.useState<ItemColorEntry | "new" | null>(null);
  const current = editing && editing !== "new" ? editing : null;

  async function save(color: ItemColor, location: string | null) {
    const res = await saveItemColorAction(current?.id ?? null, itemId, projectId, location, color);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("color_saved"));
    setEditing(null);
    onChanged?.();
  }

  async function remove() {
    if (!current) return;
    const res = await deleteItemColorAction(current.id, projectId);
    if (!res.ok) return void toast.error(res.error);
    toast.success(td("color_removed"));
    setEditing(null);
    onChanged?.();
  }

  const picker = (
    <ColorPicker
      open={editing !== null}
      title={itemName}
      projectId={projectId}
      current={current}
      onClose={() => setEditing(null)}
      onPick={save}
      onRemove={current ? remove : undefined}
    />
  );

  if (compact)
    return (
      <>
        {colors.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={disabled}
            onClick={() => setEditing(c)}
            title={td("color_change")}
            className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/40"
          >
            <ColorSwatch hex={c.hex} className="size-3.5" />
            {/* El nombre completo, en varias líneas si hace falta (en el teléfono se cortaba a la mitad). */}
            <span className="min-w-0 text-left">
              {c.location && <span className="font-normal text-muted-foreground">{c.location}: </span>}
              {colorLabel(c)}
            </span>
            {c.sampleId && <BadgeCheck className="size-3.5 shrink-0 text-success" aria-label={td("color_from_approved")} />}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setEditing("new")}
          className={
            colors.length === 0
              ? "inline-flex items-center gap-1.5 rounded-md border border-warning/50 bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning transition-colors hover:bg-warning/20"
              : "inline-flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/40"
          }
        >
          {colors.length === 0 ? <PaintBucket className="size-3.5" /> : <Plus className="size-3.5" />}
          {colors.length === 0 ? td("color_missing") : td("color_short")}
        </button>
        {picker}
      </>
    );

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {colors.length === 0 ? (
        <span className={`text-sm ${fallback ? "text-foreground" : "text-warning"}`}>{fallback || td("color_pending")}</span>
      ) : (
        <ul className="flex flex-col gap-1">
          {colors.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setEditing(c)}
                className="group flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left text-sm hover:bg-muted/50"
                title={td("color_change")}
              >
                <ColorSwatch hex={c.hex} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-muted-foreground">{c.location || td("color_loc_all")}: </span>
                  <span className="font-medium text-foreground">{colorLabel(c)}</span>
                </span>
                {c.sampleId && <BadgeCheck className="size-4 shrink-0 text-success" aria-label={td("color_from_approved")} />}
                <Pencil className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" size="sm" variant="outline" className="self-start" disabled={disabled} onClick={() => setEditing("new")}>
        <Plus />
        {colors.length === 0 ? td("color_add") : td("color_add_more")}
      </Button>
      {picker}
    </div>
  );
}
