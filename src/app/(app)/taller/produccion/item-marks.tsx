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

/** Los ítems en la tarjeta: la misma fila gris del tablero de Diseño (nombre y los íconos de lo que lleva), bajo su área. */
export function ItemsLine({ items, max }: { items: ReceptionItem[]; max?: number }) {
  const { td } = useTd();
  const { rt } = useRt();
  // En la tarjeta, los primeros `max` y «y n más»: una orden de 8 ítems no hace la tarjeta altísima (Carlos, 22 dic).
  const limit = max ?? Infinity;
  const groups = groupByArea(items, (a, b) => ({
    ...a,
    needsPaint: a.needsPaint || b.needsPaint,
    colors: [...a.colors, ...b.colors],
    features: [...new Set([...a.features, ...b.features])],
  }));
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const before = groups.map((_, k) => groups.slice(0, k).reduce((n, g) => n + g.items.length, 0));
  const shown = groups.map((g, k) => ({ ...g, items: g.items.slice(0, Math.max(0, limit - before[k])) })).filter((g) => g.items.length > 0);
  const hidden = total - shown.reduce((n, g) => n + g.items.length, 0);
  return (
    <span className="flex flex-col gap-1">
      {shown.map((g) => (
        <React.Fragment key={g.area}>
          {g.area && <span className="text-xs text-muted-foreground">{noBreak(g.area)}</span>}
          {g.items.map((i) => (
            <span key={i.id} className="flex items-center gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 text-sm text-foreground">
              <span className="min-w-0 flex-1 truncate">{noBreak(i.name)}</span>
              <ItemFeatureIcons item={i} td={td} />
            </span>
          ))}
        </React.Fragment>
      ))}
      {hidden > 0 && <span className="px-1 text-xs text-muted-foreground">{rt("items_more", { n: hidden })}</span>}
    </span>
  );
}

/** Los ítems en la orden abierta: uno por fila, con lo que lleva escrito y no solo en ícono. */
export function ItemsList({ items }: { items: ReceptionItem[] }) {
  const { rt } = useRt();
  const { td } = useTd();
  // Por área, como la tarjeta (el área una vez arriba, no repetida en cada fila; Carlos, 22 dic).
  const areas = [...new Set(items.map((i) => i.area))];
  return (
    <div className="flex flex-col gap-2">
      {areas.map((area) => (
        <div key={area} className="flex flex-col gap-1">
          {area && <p className="text-xs text-muted-foreground">{noBreak(area)}</p>}
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
      {items.filter((i) => i.area === area).map((i) => (
        <li key={i.id} className="flex flex-col gap-1 px-3 py-2">
          <span className="text-sm font-medium text-foreground">{noBreak(i.name)}</span>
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
        </div>
      ))}
    </div>
  );
}
