"use client";

import * as React from "react";

// Seudoaleatorio fijo por pieza: el mismo en cada render (la regla de pureza no deja usar Math.random aquí).
const rnd = (i: number, k: number) => (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;

const COLORS = ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#eab308"];

/**
 * Lluvia de confeti de unos segundos (cumpleaños). Sin librerías: piezas con una animación CSS; se quita sola.
 * Con «reducir movimiento» del teléfono no sale.
 */
export function Confetti({ pieces = 70, ms = 4500 }: { pieces?: number; ms?: number }) {
  const [on, setOn] = React.useState(true);
  const bits = React.useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        left: rnd(i, 0) * 100,
        delay: rnd(i, 1) * 0.8,
        dur: 2.2 + rnd(i, 2) * 2,
        size: 6 + rnd(i, 3) * 6,
        color: COLORS[i % COLORS.length],
        spin: rnd(i, 4) > 0.5 ? 1 : -1,
        round: rnd(i, 5) > 0.7,
      })),
    [pieces],
  );
  React.useEffect(() => {
    const id = window.setTimeout(() => setOn(false), ms);
    return () => window.clearTimeout(id);
  }, [ms]);
  if (!on) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden motion-reduce:hidden">
      <style>{`@keyframes ebony-confetti{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(calc(var(--s)*720deg))}}`}</style>
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute top-0"
          style={{
            left: `${b.left}%`,
            width: b.size,
            height: b.round ? b.size : b.size * 0.45,
            background: b.color,
            borderRadius: b.round ? "9999px" : 2,
            animation: `ebony-confetti ${b.dur}s ${b.delay}s cubic-bezier(.25,.6,.45,1) forwards`,
            transform: "translateY(-10vh)",
            ["--s" as string]: b.spin,
          }}
        />
      ))}
    </div>
  );
}
