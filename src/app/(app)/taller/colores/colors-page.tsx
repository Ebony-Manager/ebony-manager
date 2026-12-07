"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { History, Palette } from "lucide-react";

import { PAGE_CLASS, PageHeader } from "@/components/shared/page-header";
import { TallerTabs, type TallerTab } from "../taller-tabs";
import { SegmentedFilter } from "@/components/shared/page-breadcrumb";
import type { PaintColor, PaintColorUse, TallerPainter, VeneerType, WorkOrder } from "@/types/taller";
import { ColorsList } from "../colors-view";
import { useTt } from "../shared";
import { ColorsHistory } from "./colors-history";

/** Historial de colores: por color (catálogo + dónde se usó) o las muestras pedidas (al tocar una se abre en Taller). */
export function ColorsPage({
  orders,
  painters,
  veneers,
  catalog,
  uses,
  tabs,
}: {
  orders: WorkOrder[];
  painters: TallerPainter[];
  veneers: VeneerType[];
  catalog: PaintColor[];
  uses: PaintColorUse[];
  tabs: TallerTab[];
}) {
  const { tt } = useTt();
  const router = useRouter();
  const [tab, setTab] = React.useState<"colors" | "samples">("colors");
  return (
    <div className={PAGE_CLASS}>
      <PageHeader title={tt("title")} subtitle={tt("colors_subtitle")} />
      <TallerTabs current="colores" tabs={tabs} />
      <SegmentedFilter
        value={tab}
        onChange={setTab}
        options={[
          { value: "colors" as const, label: tt("history_tab_colors"), icon: History },
          { value: "samples" as const, label: tt("history_tab_samples"), icon: Palette },
        ]}
      />
      {tab === "colors" ? (
        <ColorsHistory catalog={catalog} uses={uses} />
      ) : (
        <ColorsList orders={orders} painters={painters} veneers={veneers} onOpen={(id) => router.push(`/taller?trabajo=${id}`)} />
      )}
    </div>
  );
}
