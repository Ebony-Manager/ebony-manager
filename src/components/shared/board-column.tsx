import * as React from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Una columna de TODOS los tableros por etapa (Ventas, Taller, Diseño…; ver UI-RULES.md): fondo gris suave, una
 * raya arriba del color de la etapa y, en el encabezado, su ícono (del mismo color), el nombre y cuántas hay.
 * Las tarjetas de adentro llevan la misma raya a la izquierda (`boardCardAccent`). Lo demás que reciba (arrastrar
 * y soltar) pasa tal cual al contenedor.
 */
export function BoardColumn({
  icon: Icon,
  color,
  title,
  count,
  extra,
  className,
  children,
  ...rest
}: {
  icon: LucideIcon;
  /** Color de la etapa: una variable del tema (`var(--success)`; ver `TONE_COLOR`). */
  color: string;
  title: string;
  count: number;
  /** A la derecha del encabezado (ej. el total en dinero). */
  extra?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "title" | "color">) {
  return (
    <section
      {...rest}
      className={cn("flex min-w-0 flex-col gap-2 rounded-lg border-t-[3px] bg-muted/40 p-2 transition-colors", className)}
      style={{ borderTopColor: color }}
    >
      <header className="flex items-center justify-between gap-2 px-1 pt-0.5">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Icon className="size-3.5 shrink-0" style={{ color }} />
          {title}
          <span className="font-normal text-muted-foreground">{count}</span>
        </span>
        {extra}
      </header>
      {children}
    </section>
  );
}

/** La raya de color a la izquierda de una tarjeta del tablero: va con `border-l-[3px]` en la clase. */
export const boardCardAccent = (color: string): React.CSSProperties => ({ borderLeftColor: color });

/** Mensaje de columna vacía dentro de `BoardColumn`. */
export function BoardColumnEmpty({ children }: { children: React.ReactNode }) {
  return <p className="px-1 py-4 text-center text-xs text-muted-foreground">{children}</p>;
}

/**
 * Tarjeta en un estado final (lista, aprobada, perdida, cancelada): se ve atenuada (vuelve a verse normal al pasar
 * el mouse), para que la vista salte a lo que sí pide atención. Va siempre con la etiqueta del estado arriba
 * (`StatusBadge` o la de la etapa): el color nunca es la única señal.
 */
export const BOARD_CARD_DONE = "opacity-65 hover:opacity-100";
