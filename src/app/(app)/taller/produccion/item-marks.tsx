"use client";

import * as React from "react";
import { PaintBucket } from "lucide-react";

import { ColorSwatch } from "@/components/shared/color-swatch";
import { colorLabel } from "@/lib/colores/codes";
import { groupByArea } from "@/lib/produccion/flow";
import type { ReceptionItem } from "@/types/recepcion";
import { FEATURE_ICON, ItemFeatureIcons, useTd } from "@/app/(app)/diseno/shared";
import { useRt } from "../recepcion/reception-shared";

/** Un nombre no se parte en su guion («P-» arriba y «07» abajo). */
const noBreak = (s: string) => s.replace(/-/g, "\u2011");

/** Los ítems en la tarjeta, por área, cada uno con los íconos de lo que lleva (pintura, luz, vidrio, metal…): a simple
 *  vista se sabe qué debería tener el mueble. */
export function ItemsLine({ items }: { items: ReceptionItem[] }) {
  const { td } = useTd();
  const groups = groupByArea(items, (a, b) => ({
    ...a,
    needsPaint: a.needsPaint || b.needsPaint,
    colors: [...a.colors, ...b.colors],
    features: [...new Set([...a.features, ...b.features])],
  }));
  return (
    <span className="flex flex-col gap-0.5 text-xs text-foreground">
      {groups.map((g) => (
        <span key={g.area}>
          {g.area && <span className="text-muted-foreground">{noBreak(g.area)}: </span>}
          {g.items.map((i, n) => (
            <React.Fragment key={i.id}>
              {n > 0 && " "}
              <span className="mr-0.5 inline-flex max-w-full items-center gap-1 align-bottom">
                <span className="min-w-0">
                  {noBreak(i.name)}
                  {n < g.items.length - 1 && !i.needsPaint && i.features.length === 0 && ","}
                </span>
                <ItemFeatureIcons item={i} td={td} />
              </span>
            </React.Fragment>
          ))}
        </span>
      ))}
    </span>
  );
}

/** Los ítems en la orden abierta: uno por fila, con lo que lleva escrito y no solo en ícono. */
export function ItemsList({ items }: { items: ReceptionItem[] }) {
  const { rt } = useRt();
  const { td } = useTd();
  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
      {items.map((i) => (
        <li key={i.id} className="flex flex-col gap-1 px-3 py-2">
          <span className="text-sm text-foreground">
            <span className="font-medium">{noBreak(i.name)}</span>
            {i.area && <span className="text-muted-foreground"> · {i.area}</span>}
          </span>
          {(i.needsPaint || i.features.length > 0) && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {i.needsPaint && i.colors.length === 0 && (
                <span className="inline-flex items-center gap-1 text-warning">
                  <PaintBucket className="size-3.5" />
                  {rt("mark_paint_missing")}
                </span>
              )}
              {i.needsPaint &&
                i.colors.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1">
                    <PaintBucket className="size-3.5" />
                    <ColorSwatch hex={c.hex} size="sm" className="size-3.5" />
                    {c.location ? `${c.location}: ` : ""}
                    {colorLabel(c)}
                  </span>
                ))}
              {i.features.map((f) => {
                const Icon = FEATURE_ICON[f];
                return (
                  <span key={f} className="inline-flex items-center gap-1">
                    <Icon className="size-3.5" />
                    {td(`feat_${f}`)}
                  </span>
                );
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
