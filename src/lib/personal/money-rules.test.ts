import { describe, expect, it } from "vitest";

import { addMonths, amountProblem, canAsk, moneyChecks, normId, normPhone, totalToDeduct, type MoneyPerson } from "./money-rules";

const today = "2026-12-28";
const emp: MoneyPerson = { kind: "employee", startDate: "2023-08-15", baseCents: 425_00, owes: false, waiting: false, history: [] };

/** Las reglas que no cumple. */
const fails = (p: MoneyPerson, type: "adelanto" | "prestamo", day = today) => moneyChecks(p, type, day).filter((c) => !c.ok).map((c) => (c.from ? `${c.rule} ${c.from}` : c.rule));

describe("moneyChecks (quién puede pedir)", () => {
  it("empleado con antigüedad y sin deudas: todo en verde", () => {
    expect(moneyChecks(emp, "prestamo", today).map((c) => c.rule)).toEqual(["months", "owes", "per_year"]);
    expect(canAsk(moneyChecks(emp, "adelanto", today))).toBe(true);
    expect(canAsk(moneyChecks(emp, "prestamo", today))).toBe(true);
  });
  it("sin el tiempo mínimo: dice desde cuándo", () => {
    const p = { ...emp, startDate: "2026-09-29" };
    expect(fails(p, "adelanto")).toEqual(["months 2026-12-29"]);
    expect(fails(p, "adelanto", "2026-12-29")).toEqual([]);
    expect(fails(p, "prestamo")).toEqual(["months 2027-09-29"]);
    expect(fails({ ...emp, startDate: null }, "adelanto")).toEqual(["no_date"]);
  });
  it("debe y tiene una en espera: se ven las dos", () => {
    expect(fails({ ...emp, owes: true, waiting: true }, "adelanto")).toEqual(["owes", "waiting"]);
  });
  it("un préstamo y cuatro adelantos cada 12 meses", () => {
    expect(fails({ ...emp, history: [{ type: "prestamo", date: "2026-11-18" }] }, "prestamo")).toEqual(["per_year 2027-11-18"]);
    expect(fails({ ...emp, history: [{ type: "prestamo", date: "2025-12-28" }] }, "prestamo")).toEqual([]);
    const four = ["2026-08-15", "2026-11-11", "2026-11-12", "2026-12-14"].map((date) => ({ type: "adelanto" as const, date }));
    expect(fails({ ...emp, history: four }, "adelanto")).toEqual(["per_year 2027-08-15"]);
    expect(fails({ ...emp, history: [...four, { type: "adelanto", date: "2026-12-24" }] }, "adelanto")).toEqual(["per_year 2027-11-11"]);
    expect(moneyChecks({ ...emp, history: four.slice(1) }, "adelanto", today).find((c) => c.rule === "per_year")).toMatchObject({ ok: true, used: 3 });
  });
  it("contratista: sin antigüedad ni tope al año, pero con algo por cobrar", () => {
    const c: MoneyPerson = { ...emp, kind: "contractor", startDate: null, baseCents: 500_00 };
    expect(fails(c, "prestamo")).toEqual([]);
    expect(fails({ ...c, baseCents: 0 }, "adelanto")).toEqual(["nothing"]);
  });
});

describe("amountProblem (cuánto)", () => {
  it("adelanto: hasta 15% de la quincena", () => {
    expect(amountProblem(emp, "adelanto", 63_75, 1)).toBeNull();
    expect(amountProblem(emp, "adelanto", 63_76, 1)).toBe("amount");
  });
  it("préstamo: con el 20%, ninguna cuota pasa del 15%", () => {
    expect(totalToDeduct("prestamo", 200_00)).toBe(240_00);
    expect(amountProblem(emp, "prestamo", 318_75, 6)).toBeNull();
    expect(amountProblem(emp, "prestamo", 318_76, 6)).toBe("amount");
    expect(amountProblem(emp, "prestamo", 200_00, 4)).toBeNull();
    expect(amountProblem(emp, "prestamo", 200_00, 3)).toBe("installments");
  });
  it("contratista: hasta la mitad de lo que tiene por cobrar", () => {
    const c: MoneyPerson = { ...emp, kind: "contractor", baseCents: 1000_00 };
    expect(amountProblem(c, "prestamo", 500_00, 1)).toBeNull();
    expect(amountProblem(c, "prestamo", 500_01, 6)).toBe("amount");
  });
});

it("addMonths no se pasa de mes; cédula y celular se comparan limpios", () => {
  expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
  expect(normId("8-888-1234")).toBe(normId("8 888 1234"));
  expect(normPhone("+507 6123-4567")).toBe("61234567");
});
