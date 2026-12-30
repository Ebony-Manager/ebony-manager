"use client";

import * as React from "react";

/** Firma con el dedo (o el mouse). Tinta negra sobre blanco también en modo oscuro: así va al PDF. */
export function SignaturePad({ label, onChange, invalid }: { label: string; onChange: (canvas: HTMLCanvasElement) => void; invalid: boolean }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const last = React.useRef<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    c.width = c.clientWidth * 2;
    c.height = c.clientHeight * 2;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    Object.assign(ctx, { lineWidth: 5, lineCap: "round", lineJoin: "round", strokeStyle: "#111" });
  }, []);

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * e.currentTarget.width, y: ((e.clientY - box.top) / box.height) * e.currentTarget.height };
  };
  return (
    <canvas
      ref={ref}
      aria-label={label}
      aria-invalid={invalid}
      className="h-44 w-full touch-none rounded-xl border border-input aria-invalid:border-destructive"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = at(e);
      }}
      onPointerMove={(e) => {
        const ctx = e.currentTarget.getContext("2d");
        if (!last.current || !ctx) return;
        const p = at(e);
        ctx.beginPath();
        ctx.moveTo(last.current.x, last.current.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        last.current = p;
        onChange(e.currentTarget);
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    />
  );
}
