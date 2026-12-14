/**
 * Ponchar desde la app (Mi espacio): reglas puras de hora, día y entrada/salida. Panamá no cambia de horario:
 * siempre UTC−5.
 */

const PANAMA_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Fecha (`YYYY-MM-DD`) y minuto del día en Panamá de un instante. */
export function panamaParts(ms: number): { date: string; minutes: number } {
  const d = new Date(ms - PANAMA_OFFSET_MS);
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

export type ReviewReason = "hora_no_verificada" | "subida_tarde" | "otro_celular";

/**
 * La hora que vale de una ponchada y si hay que revisarla. En línea manda la hora del servidor. Sin conexión vale
 * la que trae el celular, que se revisa si no se pudo verificar (se reabrió la app sin datos y la hora sale del
 * reloj del teléfono) o si se sube otro día. Una hora en el futuro no se acepta.
 */
export function decidePunchTime(input: { nowMs: number; clientAtMs: number; offline: boolean; timeVerified: boolean }): {
  atMs: number;
  reviewReason: ReviewReason | null;
} {
  if (!input.offline) return { atMs: input.nowMs, reviewReason: null };
  const atMs = Math.min(input.clientAtMs, input.nowMs);
  if (!input.timeVerified || input.clientAtMs > input.nowMs + 2 * 60 * 1000) return { atMs, reviewReason: "hora_no_verificada" };
  if (panamaParts(atMs).date !== panamaParts(input.nowMs).date) return { atMs, reviewReason: "subida_tarde" };
  return { atMs, reviewReason: null };
}

/** Lo que toca marcar: si la última del día fue entrada, salida; si no, entrada. */
export function nextKind(todayKinds: readonly ("in" | "out" | "unknown")[]): "in" | "out" {
  return todayKinds[todayKinds.length - 1] === "in" ? "out" : "in";
}

/** Enlace de Google Maps a un punto (lo que Asistencia abre con el ícono del mapa). */
export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
