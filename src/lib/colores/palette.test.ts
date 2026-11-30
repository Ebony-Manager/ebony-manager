import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { findPalette, matchPalette, searchPalette, type PaletteColor } from "./palette";

const list = JSON.parse(readFileSync("public/data/paletas.json", "utf8")) as PaletteColor[];

describe("tabla de paletas", () => {
  it("trae los colores que usamos, con su nombre", () => {
    expect(findPalette(list, "SW 7029")?.n).toBe("Agreeable Gray");
    expect(findPalette(list, "BM 1465")?.n).toBe("Nimbus");
    expect(findPalette(list, "BM OC-17")?.n).toBe("White Dove");
    expect(list.every((p) => /^#[0-9a-f]{6}$/.test(p.h))).toBe(true);
  });
  it("busca por código o nombre, dentro de la marca", () => {
    expect(searchPalette(list, "7029", "SW")[0].c).toBe("SW 7029");
    expect(searchPalette(list, "sw 7029", "SW")[0].c).toBe("SW 7029");
    expect(searchPalette(list, "agreeable", "SW")[0].n).toBe("Agreeable Gray");
    expect(searchPalette(list, "oc-17", "BM")[0].c).toBe("BM OC-17");
    expect(searchPalette(list, "agreeable", "BM").every((p) => p.c.startsWith("BM"))).toBe(true);
  });
});

describe("matchPalette", () => {
  it("reconoce lo ya escrito", () => {
    expect(matchPalette(list, "SW 6082", "SW")?.c).toBe("SW 6082");
    expect(matchPalette(list, "Crisp Romaine 686", "BM")?.c).toBe("BM 686");
    expect(matchPalette(list, "Agreeable Gray", "SW")?.c).toBe("SW 7029");
  });
});
