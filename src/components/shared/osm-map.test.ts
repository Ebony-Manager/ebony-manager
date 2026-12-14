import { describe, expect, it } from "vitest";

import { fitZoom } from "./osm-map";

describe("fitZoom", () => {
  it("acerca al máximo con un solo punto", () => {
    expect(fitZoom([{ lat: 9.0, lng: -79.5 }], 360, 144)).toBe(17);
  });
  it("aleja para que quepan puntos separados (Ciudad de Panamá ↔ Colón)", () => {
    const z = fitZoom([{ lat: 8.98, lng: -79.52 }, { lat: 9.36, lng: -79.9 }], 600, 384);
    expect(z).toBeLessThan(12);
    expect(z).toBeGreaterThan(7);
  });
});
