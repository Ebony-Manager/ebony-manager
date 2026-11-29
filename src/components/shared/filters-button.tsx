"use client";

import * as React from "react";
import { SlidersHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/**
 * El botón «Filtros» de una lista o tablero (ver UI-RULES.md): los filtros que no se usan a cada rato van en un panel
 * para no gastar filas en el teléfono; el numerito dice cuántos hay puestos. Debajo de la barra, los puestos se
 * muestran con `<ActiveFilterChips>` para que nunca se olvide que se está filtrando.
 */
export function FiltersButton({
  active,
  label,
  clearLabel,
  onClear,
  children,
}: {
  /** Cuántos filtros cambian lo que se ve. */
  active: number;
  label: string;
  clearLabel: string;
  onClear: () => void;
  /** Los bloques del panel (`<FilterBlock>`). */
  children: React.ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon" variant="outline" className={cn("relative size-9 shrink-0", active > 0 && "border-primary/60 bg-primary/5 text-primary")} aria-label={label} title={label}>
          <SlidersHorizontal className="size-4" />
          {active > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">{active}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col gap-3 p-3">
        {children}
        {active > 0 && (
          <button type="button" onClick={onClear} className="self-start text-xs font-medium text-primary hover:underline">
            {clearLabel}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Un filtro dentro del panel: su nombre arriba y el control debajo. */
export function FilterBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

/** Los filtros puestos, como etiquetas que se quitan con la X. No muestra nada si no hay ninguno. */
export function ActiveFilterChips({ chips }: { chips: { key: string; label: string; onClear: () => void }[] }) {
  if (chips.length === 0) return null;
  return (
    <div className="-mt-1 flex flex-wrap gap-1.5">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.onClear}
          className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/5 py-0.5 pr-1.5 pl-2.5 text-xs font-medium text-foreground"
        >
          {c.label}
          <X className="size-3 text-muted-foreground" />
        </button>
      ))}
    </div>
  );
}
