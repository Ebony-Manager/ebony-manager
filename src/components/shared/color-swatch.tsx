import { cn } from "@/lib/utils";

/**
 * El cuadrito de color de una pintura (aproximado: la pantalla no es la muestra). Sin color, un cuadrito rayado
 * para que la fila no salte.
 */
export function ColorSwatch({ hex, size = "sm", className, title }: { hex: string | null | undefined; size?: "sm" | "md" | "lg"; className?: string; title?: string }) {
  // Esquinas fijas (no las del tema, que son muy redondas): el cuadrito se ve cuadrito en todos los tamaños.
  const box = size === "lg" ? "size-14 rounded-[6px]" : size === "md" ? "size-8 rounded-[5px]" : "size-5 rounded-[4px]";
  return (
    <span
      aria-hidden={!title}
      title={title}
      className={cn(
        "inline-block shrink-0 border border-border",
        box,
        !hex && "bg-[repeating-linear-gradient(45deg,transparent_0_4px,var(--color-border)_4px_5px)]",
        className,
      )}
      style={hex ? { backgroundColor: hex } : undefined}
    />
  );
}
