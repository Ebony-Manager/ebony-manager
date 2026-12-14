import { describe, expect, it } from "vitest";

import { decidePunchTime, nextKind, panamaParts } from "./app-punch";

const at = (iso: string) => Date.parse(iso);

describe("panamaParts", () => {
  it("UTC−5: las 12:30 UTC son las 7:30 en Panamá, y la medianoche UTC todavía es el día anterior", () => {
    expect(panamaParts(at("2026-12-14T12:30:00Z"))).toEqual({ date: "2026-12-14", minutes: 7 * 60 + 30 });
    expect(panamaParts(at("2026-12-15T02:00:00Z"))).toEqual({ date: "2026-12-14", minutes: 21 * 60 });
  });
});

describe("decidePunchTime", () => {
  const now = at("2026-12-14T20:00:00Z");
  it("en línea manda la hora del servidor", () => {
    expect(decidePunchTime({ nowMs: now, clientAtMs: now - 3_600_000, offline: false, timeVerified: false })).toEqual({ atMs: now, reviewReason: null });
  });
  it("sin conexión, verificada y subida el mismo día: vale y no se revisa", () => {
    expect(decidePunchTime({ nowMs: now, clientAtMs: now - 3_600_000, offline: true, timeVerified: true })).toEqual({ atMs: now - 3_600_000, reviewReason: null });
  });
  it("sin conexión con la hora del teléfono: se revisa", () => {
    expect(decidePunchTime({ nowMs: now, clientAtMs: now - 3_600_000, offline: true, timeVerified: false }).reviewReason).toBe("hora_no_verificada");
  });
  it("subida otro día: se revisa", () => {
    expect(decidePunchTime({ nowMs: now, clientAtMs: now - 24 * 3_600_000, offline: true, timeVerified: true }).reviewReason).toBe("subida_tarde");
  });
  it("una hora en el futuro no pasa: queda la del servidor y se revisa", () => {
    expect(decidePunchTime({ nowMs: now, clientAtMs: now + 3_600_000, offline: true, timeVerified: true })).toEqual({ atMs: now, reviewReason: "hora_no_verificada" });
  });
});

describe("nextKind", () => {
  it("entrada, luego salida, luego entrada otra vez", () => {
    expect(nextKind([])).toBe("in");
    expect(nextKind(["in"])).toBe("out");
    expect(nextKind(["in", "out"])).toBe("in");
  });
});
