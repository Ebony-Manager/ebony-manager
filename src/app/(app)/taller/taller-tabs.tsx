"use client";

import { useRouter } from "next/navigation";

import { SubTabs } from "@/components/shared/page-header";
import { useTt } from "./shared";

export type TallerTab = "trabajos" | "recepcion" | "colores";

const HREF: Record<TallerTab, string> = { trabajos: "/taller", recepcion: "/taller/recepcion", colores: "/taller/colores" };

/**
 * Las pestañas de Taller: Trabajos (CNC y muestras), Recepción (lo que entregan los proveedores de cada orden) y
 * Colores (historial). Cada quien ve las que le tocan; con una sola, no se muestran.
 */
export function TallerTabs({ current, tabs }: { current: TallerTab; tabs: TallerTab[] }) {
  const { tt } = useTt();
  const router = useRouter();
  if (tabs.length < 2) return null;
  return <SubTabs value={current} onChange={(v) => router.push(HREF[v])} tabs={tabs.map((v) => ({ value: v, label: tt(`tab_${v}`) }))} />;
}
