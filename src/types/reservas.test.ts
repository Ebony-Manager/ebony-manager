import { describe, expect, it } from "vitest";
import { boardLabel, reserveTotals } from "./reservas";

describe("reservas", () => {
  it("suma lo comprado, usado, lo que queda y el costo", () => {
    const line = (quantity: number, used: number, unitCostCents: number) => ({ id: "", board: "", thicknessMm: 18, quantity, unitCostCents, used, remaining: quantity - used, uses: [] });
    expect(reserveTotals({ lines: [line(10, 4, 4500), line(5, 0, 6000)] })).toEqual({ quantity: 15, used: 4, remaining: 11, costCents: 75000 });
  });
  it("nombre del tablero con su espesor", () => {
    expect(boardLabel({ board: "Melamina Blanco Nieve", thicknessMm: 18 })).toBe("Melamina Blanco Nieve · 18 mm");
  });
});
