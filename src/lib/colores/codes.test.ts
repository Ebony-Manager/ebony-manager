import { describe, expect, it } from "vitest";
import { colorLabel, familyOfCode, isGenericColorName, normalizeSupplierCode, paletteCodeIn } from "./codes";

describe("normalizeSupplierCode", () => {
  it("pone en forma lo que se escribe a mano", () => {
    for (const raw of ["WFOB.6501.1622", "wfob 6501 1622", "WFOB6501.1622", "WFOB.6501-1622", "WFOB.6501.1622G", " wfob.6501.1622g "]) {
      expect(normalizeSupplierCode(raw)).toBe("WFOB.6501.1622");
    }
    expect(normalizeSupplierCode("J020. 7666.985H")).toBe("J020.7666.985H");
    expect(normalizeSupplierCode("WFOT.TEXT.013")).toBe("WFOT.TEXT.013");
    expect(normalizeSupplierCode("wjob 7585 1318")).toBe("WJOB.7585.1318");
  });
  it("rechaza lo que no tiene las tres partes", () => {
    for (const raw of ["6501.1622", "65011622", "1622", "SW 7004", "Gris coco"]) expect(normalizeSupplierCode(raw)).toBeNull();
    expect(normalizeSupplierCode("  ")).toBe("");
  });
});

describe("familyOfCode / colorLabel", () => {
  it("tipo por el producto y etiqueta", () => {
    expect(familyOfCode("WFOB.6501.1622")).toBe("base_6501");
    expect(familyOfCode("J020.7666.1524")).toBe("metalizado_7666");
    expect(familyOfCode("WFOT.TEXT.013")).toBe("texturizado");
    expect(colorLabel({ name: "Gris coco", code: "WFOB.6501.1622" })).toBe("Gris coco · WFOB.6501.1622");
    expect(colorLabel({ name: "Chapilla roble claro", code: null })).toBe("Chapilla roble claro");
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

describe("paletteCodeIn", () => {
  it("saca el código de paleta del nombre", () => {
    expect(paletteCodeIn("Abalone Shell (SW 6050)")).toBe("SW 6050");
    expect(paletteCodeIn("Alexandria Beige (bm hc-77)")).toBe("BM HC-77");
    expect(paletteCodeIn("Stone Harbour BM 2111-50")).toBe("BM 2111-50");
    expect(paletteCodeIn("RAL 9001")).toBe("RAL 9001");
    expect(paletteCodeIn("Croatia Green")).toBeNull();
  });
});
