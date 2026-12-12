"use client";

import { X } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Quitar algo de un formulario (una fila, un proveedor o proyecto elegido, un adjunto todavía sin guardar): una X roja
 * chica, como «Contacto 1» en Directorio (UI-RULES §«Cada concepto, una pieza»). Borrar algo ya guardado es
 * `ConfirmButton` (dos toques).
 */
export function RemoveButton({ label, onClick, disabled, className }: { label: string; onClick: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn("flex size-7 shrink-0 items-center justify-center rounded text-destructive hover:bg-destructive/10 disabled:opacity-50", className)}
    >
      <X className="size-4" />
    </button>
  );
}
