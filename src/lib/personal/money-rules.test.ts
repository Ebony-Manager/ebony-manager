import { describe, expect, it } from "vitest";

import { addMonths, amountProblem, moneyBlock, normId, normPhone, totalToDeduct, type MoneyPerson } from "./money-rules";

const today = "2026-12-28";
const emp: MoneyPerson = { kind: "employee", startDate: "2023-08-15", baseCents: 425_00, owes: false, waiting: false, history: [] };

describe("moneyBlock (quién puede pedir)", () => {
  it("empleado con antigüedad y sin deudas: puede", () => {
    expect(moneyBlock(emp, "adelanto", today)).toBeNull();
    expect(moneyBlock(emp, "prestamo", today)).toBeNull();
  });
  it("sin el tiempo mínimo: dice desde cuándo", () => {
    const p = { ...emp, startDate: "2026-09-29" };
    expect(moneyBlock(p, "adelanto", today)).toEqual({ reason: "months", from: "2026-12-29" });
    expect(moneyBlock(p, "adelanto", "2026-12-29")).toBeNull();
    expect(moneyBlock(p, "prestamo", today)).toEqual({ reason: "months", from: "2027-09-29" });
  });
  it("debe o tiene una en espera: no puede", () => {
    expect(moneyBlock({ ...emp, owes: true }, "adelanto", today)).toEqual({ reason: "owes" });
    expect(moneyBlock({ ...emp, waiting: true }, "prestamo", today)).toEqual({ reason: "waiting" });
  });
  it("un préstamo y cuatro adelantos cada 12 meses", () => {
    expect(moneyBlock({ ...emp, history: [{ type: "prestamo", date: "2026-11-18" }] }, "prestamo", today)).toEqual({ reason: "per_year", from: "2027-11-18" });
    expect(moneyBlock({ ...emp, history: [{ type: "prestamo", date: "2025-12-28" }] }, "prestamo", today)).toBeNull();
    const four = ["2026-08-15", "2026-11-11", "2026-11-12", "2026-12-14"].map((date) => ({ type: "adelanto" as const, date }));
    expect(moneyBlock({ ...emp, history: four }, "adelanto", today)).toEqual({ reason: "per_year", from: "2027-08-15" });
    expect(moneyBlock({ ...emp, history: [...four, { type: "adelanto", date: "2026-12-24" }] }, "adelanto", today)).toEqual({ reason: "per_year", from: "2027-11-11" });
  });
  it("contratista: sin antigüedad, pero con algo por cobrar", () => {
    const c: MoneyPerson = { ...emp, kind: "contractor", startDate: null, baseCents: 500_00 };
    expect(moneyBlock(c, "prestamo", today)).toBeNull();
    expect(moneyBlock({ ...c, baseCents: 0 }, "adelanto", today)).toEqual({ reason: "nothing" });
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
