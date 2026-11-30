"use client";

import * as React from "react";
import { ChevronDown, Palette } from "lucide-react";

import { SearchInput } from "@/components/shared/search-input";
import { EmptyState, ShowToggle } from "@/components/shared/page-header";
import { formatDateCompact } from "@/lib/planilla/format";
import { normalizeSearchText } from "@/lib/search";
import { cn } from "@/lib/utils";
import { ColorSwatch } from "@/components/shared/color-swatch";
import type { PaintColor, PaintColorUse } from "@/types/taller";
import { useTt } from "../shared";

/** Para buscar sin importar puntos, guiones ni espacios («6501 1622» o «sw7029» encuentran su color). */
const compact = (s: string) => normalizeSearchText(s).replace(/[\s.\-·()]/g, "");

interface ColorGroup {
  key: string;
  name: string;
  code: string | null;
  paletteCode: string | null;
  line: string | null;
  hex: string | null;
  uses: PaintColorUse[];
  projects: number;
  last: string | null;
}

/**
 * Historial de colores: por color del catálogo oficial, en qué proyectos y piezas se ha usado (lo que venía del Google
 * Sheet y los colores que se aprueban en los ítems de Diseño). Se busca por nombre, código del proveedor, código de
 * paleta o proyecto. Con «Todo el catálogo» salen también los que todavía no se han usado.
 */
export function ColorsHistory({ catalog, uses }: { catalog: PaintColor[]; uses: PaintColorUse[] }) {
  const { lang, tt } = useTt();
  const [q, setQ] = React.useState("");
  const [showAll, setShowAll] = React.useState(false);
  const [open, setOpen] = React.useState<string | null>(null);

  const groups = React.useMemo(() => {
    const byKey = new Map<string, ColorGroup>();
    for (const c of catalog) byKey.set(c.code, { key: c.code, name: c.name, code: c.code, paletteCode: c.paletteCode, line: c.line, hex: c.hex, uses: [], projects: 0, last: null });
    for (const u of uses) {
      const key = u.code ?? `sin:${u.colorName.trim().toLowerCase()}`;
      const g = byKey.get(key) ?? { key, name: u.colorName, code: u.code, paletteCode: null, line: null, hex: null, uses: [], projects: 0, last: null };
      g.uses.push(u);
      byKey.set(key, g);
    }
    for (const g of byKey.values()) {
      g.uses.sort((a, b) => (b.usedOn ?? "").localeCompare(a.usedOn ?? ""));
      g.projects = new Set(g.uses.map((u) => u.projectId ?? u.projectName?.toLowerCase() ?? "")).size;
      g.last = g.uses[0]?.usedOn ?? null;
    }
    // Los más usados últimamente primero; los que nunca se usaron, por nombre.
    return [...byKey.values()].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? "") || a.name.localeCompare(b.name));
  }, [catalog, uses]);

  const needle = compact(q);
  const rows = groups.filter((g) => {
    if (!needle && !showAll && g.uses.length === 0) return false;
    if (!needle) return true;
    return [g.name, g.code, g.paletteCode, ...g.uses.map((u) => u.projectName)].some((v) => v && compact(v).includes(needle));
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={setQ} placeholder={tt("history_search_ph")} className="w-full sm:w-80" />
        <ShowToggle checked={showAll} onChange={setShowAll} label={`${tt("history_show_all")} (${catalog.length})`} />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Palette}>{q ? tt("no_results") : tt("history_empty")}</EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {rows.map((g) => {
            const expanded = open === g.key;
            return (
              <li key={g.key}>
                <button
                  type="button"
                  disabled={g.uses.length === 0}
                  onClick={() => setOpen(expanded ? null : g.key)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/40 disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <ColorSwatch hex={g.hex} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{g.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[g.code ?? tt("history_no_code"), g.paletteCode, g.line].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted-foreground">
                    {g.uses.length === 0 ? (
                      tt("history_unused")
                    ) : (
                      <>
                        <span className="block">{g.projects === 1 ? tt("history_projects_1") : tt("history_projects", { n: g.projects })}</span>
                        {g.last && <span className="block">{formatDateCompact(lang, g.last)}</span>}
                      </>
                    )}
                  </span>
                  {g.uses.length > 0 && <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />}
                </button>
                {expanded && (
                  <ul className="flex flex-col gap-1 bg-muted/30 px-3 py-2">
                    {g.uses.map((u, i) => (
                      <li key={i} className="flex items-start justify-between gap-3 text-xs">
                        <span className="min-w-0">
                          <span className="block font-medium text-foreground">{u.projectName ?? tt("internal")}</span>
                          {u.piece && <span className="block text-muted-foreground">{u.piece}</span>}
                        </span>
                        <span className="shrink-0 text-muted-foreground">{u.usedOn ? formatDateCompact(lang, u.usedOn) : ""}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
