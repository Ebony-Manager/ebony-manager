import { describe, expect, it } from "vitest";
import { laborAmountCents, laborTotals, orderMissing, supplierCounts } from "./missing";

describe("orderMissing", () => {
  const ok = { supplierCount: 1, suppliersWithoutQuote: 0, hardwareOk: true };
  it("pide ítems, los 3 documentos, proveedores y la mano de obra", () => {
    expect(orderMissing({ itemCount: 0, fileKinds: [], laborCount: 0, supplierCount: 0, suppliersWithoutQuote: 0, hardwareOk: false })).toEqual(["items", "hoja_ruta", "despiece", "optimizacion", "proveedores", "herrajes"]);
  });
  it("con todo no falta nada", () => {
    expect(orderMissing({ itemCount: 2, fileKinds: ["hoja_ruta", "despiece", "optimizacion"], laborCount: 3, ...ok })).toEqual([]);
  });
  it("con varios archivos del mismo tipo cuenta uno", () => {
    expect(orderMissing({ itemCount: 1, fileKinds: ["despiece", "despiece", "hoja_ruta"], laborCount: 1, ...ok })).toEqual(["optimizacion"]);
  });
  it("un proveedor sin su cotización también falta", () => {
    expect(orderMissing({ itemCount: 1, fileKinds: ["despiece", "hoja_ruta", "optimizacion"], laborCount: 1, supplierCount: 2, suppliersWithoutQuote: 1, hardwareOk: true })).toEqual(["proveedores"]);
  });
  it("supplierCounts mira qué proveedores tienen su archivo", () => {
    expect(supplierCounts({ suppliers: [{ id: "a" }, { id: "b" }], files: [{ supplierRowId: "a" }, { supplierRowId: null }] })).toEqual({ supplierCount: 2, suppliersWithoutQuote: 1 });
  });
});

describe("mano de obra", () => {
  it("calcula cantidad × tarifa y suma por contratista", () => {
    expect(laborAmountCents({ quantity: 2.5, unitPriceCents: 7600 })).toBe(19000);
    const t = laborTotals([
      { contractorType: "ebanista", quantity: 2.5, unitPriceCents: 7600 },
      { contractorType: "ebanista", quantity: 1, unitPriceCents: 3400 },
      { contractorType: "pintor", quantity: 3, unitPriceCents: 4700 },
    ]);
    expect(t.get("ebanista")).toBe(22400);
    expect(t.get("pintor")).toBe(14100);
  });
});
