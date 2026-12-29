import { describe, expect, it } from "vitest";

import type { CashExpense } from "@/types/caja";
import { photoTwins, similarExpense } from "./duplicates";

const file = (id: string, md5: string | null) => ({ id, md5 });

describe("photoTwins", () => {
  it("encuentra la misma foto subida otra vez", () => {
    expect(photoTwins([file("vieja", "aa"), file("otra", "bb"), file("nueva", "aa")], ["nueva"])).toEqual(["vieja"]);
  });
  it("no se cuenta a sí misma ni junta archivos sin huella", () => {
    expect(photoTwins([file("nueva", "aa"), file("otra", "bb")], ["nueva"])).toEqual([]);
    expect(photoTwins([file("a", null), file("b", null)], ["a"])).toEqual([]);
  });
});

describe("similarExpense", () => {
  const gas = { id: "1", amountCents: 1500, category: "gasolina", spentOn: "2026-12-31" } as CashExpense;
  it("avisa con el mismo monto y categoría en días cercanos, aunque cambie el año", () => {
    expect(similarExpense([gas], { amountCents: 1500, category: "gasolina", spentOn: "2027-01-02" })).toBe(gas);
  });
  it("no avisa si cambia el monto, la categoría o es de otra semana", () => {
    expect(similarExpense([gas], { amountCents: 1600, category: "gasolina", spentOn: "2026-12-31" })).toBeNull();
    expect(similarExpense([gas], { amountCents: 1500, category: "otro", spentOn: "2026-12-31" })).toBeNull();
    expect(similarExpense([gas], { amountCents: 1500, category: "gasolina", spentOn: "2027-01-04" })).toBeNull();
    expect(similarExpense([gas], { amountCents: 1500, category: "gasolina", spentOn: "2026-12-30" }, 0)).toBeNull();
  });
});
