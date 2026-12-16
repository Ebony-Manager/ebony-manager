"use client";

import * as React from "react";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  /** Texto chico junto al punto (ej. "Douglas · 7:02"). */
  label?: string;
  /** Color del punto: entrada (verde), salida (ámbar) o el normal. */
  tone?: "in" | "out";
  onClick?: () => void;
}

const TILE = 256;
const wx = (lng: number, z: number) => ((lng + 180) / 360) * TILE * 2 ** z;
const wy = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** z;
};

/** El zoom más cercano (≤ maxZoom) en que caben todos los puntos con margen. */
export function fitZoom(points: { lat: number; lng: number }[], w: number, h: number, maxZoom = 17): number {
  for (let z = maxZoom; z > 3; z--) {
    const xs = points.map((p) => wx(p.lng, z));
    const ys = points.map((p) => wy(p.lat, z));
    if (Math.max(...xs) - Math.min(...xs) <= w - 80 && Math.max(...ys) - Math.min(...ys) <= h - 80) return z;
  }
  return 3;
}

/**
 * Mapa de OpenStreetMap sin librerías: mosaicos alrededor de los puntos, con el zoom justo para que se vean todos.
 * Para la ubicación al ponchar (un punto) y el «Mapa de hoy» de Asistencia (varios).
 */
export function OsmMap({ points, className = "h-36", maxZoom = 17, label }: { points: MapPoint[]; className?: string; maxZoom?: number; label: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState({ w: 360, h: 144 });
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const z = points.length ? fitZoom(points, w, h, maxZoom) : 3;
  const xs = points.map((p) => wx(p.lng, z));
  const ys = points.map((p) => wy(p.lat, z));
  const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  const cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
  const left = cx - w / 2;
  const top = cy - h / 2;
  const n = 2 ** z;
  const tiles: { key: string; src: string; x: number; y: number }[] = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + h) / TILE); ty++)
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w) / TILE); tx++)
      if (ty >= 0 && ty < n) tiles.push({ key: `${tx}/${ty}`, src: `https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png`, x: tx * TILE - left, y: ty * TILE - top });

  // Nombres sin encimarse (Carlos, 16 dic): cada etiqueta ocupa más o menos su ancho; si choca con una ya puesta, ese punto
  // va sin nombre (la lista de abajo dice quién es). Cerca del borde derecho, el nombre va a la izquierda del punto.
  const placed: { x0: number; x1: number; y: number }[] = [];
  // Se decide del último al primero: el último se dibuja encima, así el nombre que queda es el del punto que se ve.
  const labels: { show: boolean; flip: boolean }[] = [];
  for (let i = points.length - 1; i >= 0; i--) labels[i] = labelFor(points[i], i);
  function labelFor(p: MapPoint, i: number) {
    if (!p.label) return { show: false, flip: false };
    const x = xs[i] - left;
    const y = ys[i] - top;
    const lw = p.label.length * 6 + 14;
    const flip = x + 12 + lw > w;
    const box = flip ? { x0: x - 8 - lw, x1: x + 8, y } : { x0: x - 8, x1: x + 12 + lw, y };
    if (placed.some((b) => Math.abs(b.y - y) < 20 && b.x0 < box.x1 && box.x0 < b.x1)) return { show: false, flip };
    placed.push(box);
    return { show: true, flip };
  }

  return (
    <div ref={ref} className={`relative overflow-hidden rounded-2xl border border-border bg-muted ${className}`} role="img" aria-label={label}>
      {tiles.map((tl) => (
        // eslint-disable-next-line @next/next/no-img-element -- mosaico de OpenStreetMap.
        <img key={tl.key} src={tl.src} alt="" width={TILE} height={TILE} className="absolute max-w-none" style={{ left: tl.x, top: tl.y }} />
      ))}
      {points.map((p, i) => {
        const dot = p.tone === "in" ? "bg-success" : p.tone === "out" ? "bg-warning" : "bg-primary";
        return (
          <button
            key={p.id}
            type="button"
            disabled={!p.onClick}
            onClick={p.onClick}
            title={p.label}
            className={`absolute flex -translate-y-2 items-center gap-1 disabled:cursor-default ${labels[i].flip ? "-translate-x-full flex-row-reverse" : "-translate-x-2"}`}
            style={{ left: xs[i] - left + (labels[i].flip ? 8 : 0), top: ys[i] - top }}
          >
            <span className={`size-4 shrink-0 rounded-full border-2 border-white shadow ${dot}`} />
            {labels[i].show && <span className="rounded-md bg-background/90 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-foreground shadow-sm">{p.label}</span>}
          </button>
        );
      })}
      <span className="absolute right-1 bottom-0.5 rounded bg-background/80 px-1 text-[9px] text-muted-foreground">© OpenStreetMap</span>
    </div>
  );
}
