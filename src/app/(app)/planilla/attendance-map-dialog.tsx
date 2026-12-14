"use client";

import * as React from "react";
import toast from "react-hot-toast";
import { MapPin } from "lucide-react";

import type { MapPunch } from "@/services/attendance";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Stepper, EmptyState } from "@/components/shared/page-header";
import { LoadingBlock } from "@/components/shared/loading-block";
import { OsmMap } from "@/components/shared/osm-map";
import { formatDateCompact } from "@/lib/planilla/format";
import { mapsLink } from "@/lib/attendance/app-punch";
import { photoUrl, THUMB_WIDTH } from "@/lib/photo-url";
import { todayInPanama } from "@/lib/contractors/contractor-loans";
import { useLang } from "@/context/language-context";
import { t, strings } from "@/lib/i18n";
import { getMapPunchesAction } from "./actions";

const hm = (m: number) => {
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
};
const shiftDate = (d: string, days: number) => new Date(Date.parse(`${d}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** «Mapa de hoy»: dónde ponchó cada quien desde la app (la última ponchada de cada persona en el mapa, y la lista). */
export function AttendanceMapDialog({ onClose }: { onClose: () => void }) {
  const { lang } = useLang();
  const tg = (k: keyof typeof strings.pagos, vars?: Record<string, string | number>) => {
    let s = t(lang, strings.pagos[k]);
    for (const [key, v] of Object.entries(vars ?? {})) s = s.replace(`{${key}}`, String(v));
    return s;
  };
  const today = todayInPanama();
  const [date, setDate] = React.useState(today);
  const [rows, setRows] = React.useState<MapPunch[] | null>(null);
  const [focus, setFocus] = React.useState<string | null>(null);

  React.useEffect(() => {
    let live = true;
    getMapPunchesAction(date)
      .then((r) => live && setRows(r))
      .catch(() => {
        if (live) setRows([]);
        toast.error(tg("att_map_error"));
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tg cambia con el idioma, no hace falta recargar.
  }, [date]);

  // En el mapa, la última ponchada de cada persona (dónde está o dónde terminó).
  const latest = React.useMemo(() => {
    const m = new Map<string, MapPunch>();
    for (const r of rows ?? []) m.set(r.name, r);
    return [...m.values()];
  }, [rows]);
  const shown = focus ? (rows ?? []).filter((r) => r.id === focus) : latest;

  return (
    // ui-allow: sin-campos (solo se mira el mapa y la lista; no hay nada que escribir)
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-[min(95vw,44rem)] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{tg("att_map_title")}</DialogTitle>
          <DialogDescription>{tg("att_map_desc")}</DialogDescription>
        </DialogHeader>
        <Stepper
          fill
          label={date === today ? tg("att_map_today") : formatDateCompact(lang, date)}
          onPrev={() => { setRows(null); setFocus(null); setDate((d) => shiftDate(d, -1)); }}
          onNext={() => { setRows(null); setFocus(null); setDate((d) => shiftDate(d, 1)); }}
          nextDisabled={date >= today}
        />
        {rows === null ? (
          <LoadingBlock />
        ) : rows.length === 0 ? (
          <EmptyState>{tg("att_map_empty")}</EmptyState>
        ) : (
          <>
            <OsmMap
              className="h-72 sm:h-96"
              label={tg("att_map_title")}
              points={shown.map((r) => ({
                id: r.id,
                lat: r.lat,
                lng: r.lng,
                tone: r.kind === "out" ? "out" : "in",
                label: `${r.name.split(" ")[0]} · ${hm(r.minutes).replace(/ [ap]\. m\./, "")}`,
                onClick: () => setFocus(focus === r.id ? null : r.id),
              }))}
            />
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
              {rows.map((r) => (
                <li key={r.id} className={`flex items-center gap-3 px-3 py-2 text-sm ${focus === r.id ? "bg-primary/5" : ""}`}>
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setFocus(focus === r.id ? null : r.id)}>
                    <span className={`size-2.5 shrink-0 rounded-full ${r.kind === "out" ? "bg-warning" : "bg-success"}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-foreground">{r.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {tg(r.kind === "out" ? "att_map_out" : "att_map_in")} {hm(r.minutes)}
                        {r.place ? ` · ${r.place}` : ""}
                      </span>
                    </span>
                  </button>
                  {r.photoPath && (
                    <a href={photoUrl("punch-photos", r.photoPath)} target="_blank" rel="noreferrer" title={tg("att_map_selfie")} className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element -- miniatura servida por /api/foto. */}
                      <img src={photoUrl("punch-photos", r.photoPath, THUMB_WIDTH)} alt={tg("att_map_selfie")} className="size-9 rounded-md object-cover" />
                    </a>
                  )}
                  <a href={mapsLink(r.lat, r.lng)} target="_blank" rel="noreferrer" title={tg("att_map_open")} className="flex size-9 shrink-0 items-center justify-center rounded-md text-primary hover:bg-muted">
                    <MapPin className="size-4" />
                  </a>
                </li>
              ))}
            </ul>
            {focus && (
              <button type="button" className="flex items-center gap-1 self-start text-xs text-primary" onClick={() => setFocus(null)}>
                {tg("att_map_all")}
              </button>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
