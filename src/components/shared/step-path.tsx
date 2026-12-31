import type { LucideIcon } from "lucide-react";
import { CircleCheck } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * El recorrido de algo por sus etapas (Diseño: Por medir → En diseño → Aprobado; orden: Borrador → … → Pedida;
 * Taller: Por hacer → En proceso → Listo) con la actual resaltada en su color: dice dónde se está parado sin leer.
 * Lo pasado lleva check verde; lo que viene, tenue. Va en el encabezado de color de cada ficha (ver UI-RULES.md),
 * centrado en la ventana (Carlos, 15 dic).
 */
export function StepPath({
  steps,
  current,
  label,
  className,
  compact = false,
}: {
  steps: { key: string; label: string; icon: LucideIcon; color: string }[];
  /** Índice del paso actual; igual al largo = todo hecho. */
  current: number;
  label?: string;
  className?: string;
  /** Muchos pasos (Producción: 6): también en la computadora, solo el actual con su nombre; los demás, su ícono (con su
   * nombre al pasar el mouse). Así el recorrido cabe en una línea. */
  compact?: boolean;
}) {
  return (
    <ol className={cn("flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-xs", className)} aria-label={label}>
      {steps.map((s, k) => {
        // Con 4 pasos o más, en el teléfono los que no son el actual muestran solo su ícono: el recorrido cabe en una línea.
        const compactLabel = steps.length > 3 && k !== current;
        const hideLabel = compact && k !== current;
        const done = k < current;
        const now = k === current;
        const Icon = s.icon;
        return (
          <li key={s.key} className={cn("flex items-center gap-1.5", compact && "max-sm:gap-1")}>
            {k > 0 && <span className={cn("h-px w-4", (compact || steps.length > 3) && "max-sm:w-2.5", done || now ? "bg-foreground/30" : "bg-border")} aria-hidden />}
            <span
              aria-current={now ? "step" : undefined}
              title={s.label}
              // Compacto en el teléfono: los pasos que son solo ícono, sin el aire de una cápsula (así caben los 6 en una línea).
              className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", compact && !now && "max-sm:px-1", now ? "font-semibold ring-1 ring-current" : done ? "text-muted-foreground" : "text-muted-foreground/60")}
              style={now ? { color: s.color } : undefined}
            >
              {done ? <CircleCheck className="size-3.5 text-success" /> : <Icon className="size-3.5" />}
              <span className={cn(hideLabel ? "sr-only" : compactLabel && "max-sm:sr-only")}>{s.label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** El fondo del encabezado de una ficha: un tono suave del color de su etapa (sobre la tarjeta). */
export const tintedHeader = (color: string) => ({ background: `color-mix(in srgb, ${color} 8%, var(--card))` });

/** Las clases del encabezado de color de una ficha (llega a los bordes del diálogo). */
export const TINTED_HEADER_CLASS = "-mx-5 -mt-5 flex flex-col gap-2.5 border-b border-border px-5 pt-5 pb-4 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6";
