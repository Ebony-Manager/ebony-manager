import { Cpu, Palette, type LucideIcon } from "lucide-react";

import type { WorkOrderKind } from "@/types/taller";

/**
 * Los tipos de trabajo del Taller, cada uno con UN ícono y UN color (tokens del tema), definidos una sola vez:
 * la etiqueta de la tarjeta, el filtro y el menú «Nuevo trabajo» usan este mismo. Un tipo nuevo se agrega acá
 * (y su texto `kind_<tipo>` en i18n) y ya se distingue en todo el tablero.
 */
export const WORK_KIND: Record<WorkOrderKind, { icon: LucideIcon; /** Fondo suave + ícono del color del tipo. */ chip: string; iconClass: string }> = {
  cnc: { icon: Cpu, chip: "bg-chart-1/15", iconClass: "text-chart-1" },
  muestra: { icon: Palette, chip: "bg-chart-5/20", iconClass: "text-chart-5" },
};

export const WORK_KINDS = Object.keys(WORK_KIND) as WorkOrderKind[];
