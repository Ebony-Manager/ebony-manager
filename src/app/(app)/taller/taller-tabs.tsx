"use client";

import { useRouter } from "next/navigation";

import { SubTabs } from "@/components/shared/page-header";
import { SectionTabsRow } from "@/components/layout/mobile-nav";
import { useTt } from "./shared";

export type TallerTab = "trabajos" | "recepcion";

const HREF: Record<TallerTab, string> = { trabajos: "/taller", recepcion: "/taller/recepcion" };

/**
 * Las pestañas de Taller, una por área de trabajo: Trabajos (CNC y muestras) y Recepción (lo que entregan los
 * proveedores de cada orden); vendrán más (armado, pintura…). Cada quien ve las que le tocan; con una sola, no se muestran.
 */
export function TallerTabs({ current, tabs, placement }: { current: TallerTab; tabs: TallerTab[]; placement: "top" | "page" }) {
  const { tt } = useTt();
  const router = useRouter();
  if (tabs.length < 2) return null;
  // Celular: primera fila de la pantalla, arriba del título, como las de Almacén o Ventas (UI-RULES, «Arriba de la
  // pantalla en el teléfono»; Carlos, 10 dic). Se pone como primer hijo de la página: los márgenes negativos la llevan
  // de borde a borde y hasta arriba.
  if (placement === "top")
    return (
      <div className="-mx-4 -mt-4 sm:-mx-7 sm:-mt-6 lg:hidden">
        <SectionTabsRow items={tabs.map((v) => ({ href: HREF[v], label: tt(`tab_${v}`), active: v === current, pending: 0 }))} pendingTitle="" />
      </div>
    );
  // Computadora: debajo del título, como las de Ventas.
  return (
    <div className="hidden lg:block">
      <SubTabs value={current} onChange={(v) => router.push(HREF[v])} tabs={tabs.map((v) => ({ value: v, label: tt(`tab_${v}`) }))} />
    </div>
  );
}
