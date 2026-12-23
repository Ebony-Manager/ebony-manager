import { describe, expect, it } from "vitest";

import { hasInnerCamera } from "./punch-camera";

const mediaDevices = { getUserMedia: () => undefined };

describe("hasInnerCamera (qué cámara usa Ponchar)", () => {
  it("Android y computadora: la de adentro", () => {
    expect(hasInnerCamera({ userAgent: "Mozilla/5.0 (Linux; Android 14; SM-A155M) Chrome/143", maxTouchPoints: 5, mediaDevices })).toBe(true);
    expect(hasInnerCamera({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/143", maxTouchPoints: 0, mediaDevices })).toBe(true);
  });
  it("iPhone y iPad (que se presenta como Mac): la del teléfono", () => {
    expect(hasInnerCamera({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)", maxTouchPoints: 5, mediaDevices })).toBe(false);
    expect(hasInnerCamera({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari", maxTouchPoints: 5, mediaDevices })).toBe(false);
  });
  it("navegador sin cámara para páginas: la del teléfono", () => {
    expect(hasInnerCamera({ userAgent: "Android 5", maxTouchPoints: 5 })).toBe(false);
  });
});
