import { describe, expect, it } from "vitest";
import { colorLabel, isGenericColorName, normalizeColorCode } from "./codes";

describe("normalizeColorCode", () => {
  it("base 6501: todas las formas del historial quedan igual", () => {
    for (const raw of ["6501.1622", "65011622", "6501-1622", "6501 1622", "WFOB.6501.1622", "wfob. 6501 1622"]) {
      expect(normalizeColorCode("base_6501", raw)).toBe("6501.1622");
    }
    expect(normalizeColorCode("base_6501", "6501750")).toBe("6501.750");
    expect(normalizeColorCode("base_6501", "1622")).toBeNull();
  });
  it("metalizado 7666, con letra al final", () => {
    expect(normalizeColorCode("metalizado_7666", "JO20.7666.985H")).toBe("7666.985H");
    expect(normalizeColorCode("metalizado_7666", "WOJ1. 7666.1623")).toBe("7666.1623");
  });
  it("Sherwin-Williams, Benjamin Moore y NCS", () => {
    expect(normalizeColorCode("sherwin_williams", "Sw7532")).toBe("SW 7532");
    expect(normalizeColorCode("sherwin_williams", "753")).toBeNull();
    expect(normalizeColorCode("benjamin_moore", "Bm 1650")).toBe("1650");
    expect(normalizeColorCode("benjamin_moore", "af 155")).toBe("AF-155");
    expect(normalizeColorCode("ncs", "Ncs1502y50R")).toBe("S 1502-Y50R");
    expect(normalizeColorCode("ncs", "NCS S 0300-N")).toBe("S 0300-N");
  });
  it("chapilla no lleva código; otro queda como se escribe", () => {
    expect(normalizeColorCode("chapilla", "")).toBe("");
    expect(normalizeColorCode("otro", " según muestra ")).toBe("SEGÚN MUESTRA");
  });
});

describe("isGenericColorName", () => {
  it("rechaza nombres que no dicen qué color es", () => {
    for (const n of ["SIN CODIGO", "sin código", "Muestra", "Muestra 2", "igualar", "Color 1", "x", "12", "Pieza del cliente", "Igualar color"]) {
      expect(isGenericColorName(n)).toBe(true);
    }
  });
  it("acepta un nombre inventado con sentido", () => {
    for (const n of ["Gris puerta cliente Royal", "Beige mueble existente", "Agreeable Gray", "Nogal claro"]) {
      expect(isGenericColorName(n)).toBe(false);
    }
  });
});

describe("colorLabel", () => {
  it("nombre · código, o solo el nombre", () => {
    expect(colorLabel({ name: "Gris coco", code: "6501.1622" })).toBe("Gris coco · 6501.1622");
    expect(colorLabel({ name: "Chapilla roble claro", code: "" })).toBe("Chapilla roble claro");
  });
});
