import { describe, expect, it } from "vitest";
import { habitualSuppliers, type SupplierOption } from "./produccion";

const o = (name: string, rubros: string[], uses: SupplierOption["uses"] = {}): SupplierOption => ({ id: name, name, rubros, uses });

describe("habitualSuppliers", () => {
  it("los del rubro y los ya usados para eso, los más usados primero", () => {
    const list = [o("Tandor", ["madera_laminas"]), o("Moby", ["madera_laminas"], { corte_canteo: 3 }), o("Vidriera", ["vidrios"]), o("Otro", [], { corte_canteo: 1 })];
    expect(habitualSuppliers(list, "corte_canteo").map((s) => s.name)).toEqual(["Moby", "Otro", "Tandor"]);
    expect(habitualSuppliers(list, "vidrio").map((s) => s.name)).toEqual(["Vidriera"]);
    expect(habitualSuppliers(list, "otro")).toEqual([]);
  });
});
