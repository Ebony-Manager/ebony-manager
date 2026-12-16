import { describe, expect, it } from "vitest";

import { allocateDates, allocateLeave, completionDates, currentPeriodStart, periodsDetail, inQuincena, nextCompletion, vacationBalance, vacationByQuincena } from "./vacations";

describe("períodos de vacaciones", () => {
  it("se cumplen cada año en la misma fecha: ingreso + 11 meses", () => {
    expect(completionDates("2024-01-15", null, "2026-12-31")).toEqual(["2024-12-15", "2025-12-15", "2026-12-15"]);
    expect(completionDates("2024-07-15", "2026-06-15", "2026-12-15")).toEqual([]);
    expect(nextCompletion("2024-07-15", "2026-12-15")).toBe("2027-06-15");
  });

  it("Karina: le quedan 15 días a $1,000 y hoy cumple 30 más a $1,200; una vacación gasta primero los viejos", () => {
    const setup = { startDate: "2024-01-15", monthlyCents: 120_000, openingDays: 15, openingCents: 50_000, openingFrom: "2025-12-15" };
    const before = vacationBalance(setup, [], "2026-12-15");
    expect(before.periods).toEqual([
      { due: "2025-12-15", days: 15, dayCents: 3_333, cents: 50_000 },
      { due: "2026-12-15", days: 30, dayCents: 4_000, cents: 120_000 },
    ]);
    // 24-dic al 11-ene = 19 días: 15 a $33.33 y 4 a $40.
    const detail = allocateLeave(before.periods, "2026-12-24", "2027-01-11", 4_000);
    expect(detail).toHaveLength(19);
    expect(detail.filter((x) => x.c === 3_333)).toHaveLength(14);
    expect(detail.slice(0, 15).reduce((s, x) => s + x.c, 0)).toBe(50_000); // los 15 viejos valen exacto $500
    expect(inQuincena(detail, "2026-12-16", "2026-12-31")).toEqual({ days: 8, cents: 8 * 3_333 });
    const after = vacationBalance(setup, [{ fromDate: "2026-12-24", toDate: "2027-01-11", inOpening: false, detail }], "2027-01-15");
    expect(after.periods).toEqual([{ due: "2026-12-15", days: 26, dayCents: 4_000, cents: 104_000 }]);
  });

  it("lo registrado como historial (ya dentro del saldo inicial) no gasta días; sin días, es adelanto al valor de hoy", () => {
    const setup = { startDate: "2026-10-26", monthlyCents: 25_000, openingDays: null, openingCents: null, openingFrom: null };
    const hist = { fromDate: "2026-09-05", toDate: "2026-09-15", inOpening: true, detail: [] };
    const bal = vacationBalance(setup, [hist], "2026-12-15");
    expect(bal.periods).toEqual([]);
    expect(allocateLeave(bal.periods, "2026-12-24", "2026-12-25", 833)).toEqual([
      { d: "2026-12-24", c: 833 },
      { d: "2026-12-25", c: 833 },
    ]);
  });

  it("pagada por adelantado: todo el valor en la quincena en que sale; cada quincena igual descuenta sus días", () => {
    const detail = allocateLeave([{ due: "2026-06-15", days: 15, dayCents: 2_533, cents: 38_000 }], "2026-12-24", "2027-01-08", 2_533);
    expect(detail).toHaveLength(16);
    const total = detail.reduce((s, x) => s + x.c, 0);
    const upfront = vacationByQuincena([{ fromDate: "2026-12-24", toDate: "2027-01-08", inOpening: false, detail, paidUpfront: true }]);
    expect(upfront.get("2026-12-2")).toEqual({ days: 8, cents: total, paidDays: 16 });
    expect(upfront.get("2027-1-1")).toEqual({ days: 8, cents: 0, paidDays: 0 });
    const split = vacationByQuincena([{ fromDate: "2026-12-24", toDate: "2027-01-08", inOpening: false, detail, paidUpfront: false }]);
    expect(split.get("2026-12-2")).toEqual({ days: 8, cents: 8 * 2_533, paidDays: 8 });
  });

  it("Carmen: 15 días de un saldo de $380 suman exacto $380 (el último día se lleva el redondeo)", () => {
    const detail = allocateLeave([{ due: "2026-06-15", days: 15, dayCents: 2_533, cents: 38_000 }], "2026-12-25", "2027-01-08", 2_533);
    expect(detail.reduce((s, x) => s + x.c, 0)).toBe(38_000);
  });

  it("el período en curso empieza el día después del último cumplido; sin ninguno, al ingresar", () => {
    expect(currentPeriodStart("2024-07-15", "2026-06-15", "2026-12-15")).toBe("2026-06-16");
    expect(currentPeriodStart("2024-01-15", "2025-12-15", "2026-12-15")).toBe("2026-12-16");
    expect(currentPeriodStart("2026-10-26", null, "2026-12-15")).toBe("2026-10-26");
  });

  it("cada vacación queda bajo el período del que gastó los días; lo de antes de la app, en el saldo inicial", () => {
    const setup = { startDate: "2024-01-15", monthlyCents: 120_000, openingDays: 15, openingCents: 50_000, openingFrom: "2025-12-15" };
    const before = { id: "ago", fromDate: "2026-08-15", toDate: "2026-08-30", inOpening: true, detail: [] };
    const detail = allocateLeave(vacationBalance(setup, [], "2026-12-15").periods, "2026-12-25", "2027-01-12", 4_000);
    const dic = { id: "dic", fromDate: "2026-12-25", toDate: "2027-01-12", inOpening: false, detail };
    const { periods, extra } = periodsDetail(setup, [before, dic], "2026-12-15");
    expect(periods.map((p) => [p.due, p.daysLeft, p.uses])).toEqual([
      ["2025-12-15", 0, [{ leaveId: "ago", days: 16 }, { leaveId: "dic", days: 15 }]],
      ["2026-12-15", 26, [{ leaveId: "dic", days: 4 }]],
    ]);
    expect(extra).toEqual([]);
  });

  it("días pagados sin salir: se pagan en su quincena y no salen del sueldo", () => {
    const detail = allocateDates([{ due: "2026-05-23", days: 3, dayCents: 4_333, cents: 13_000 }], ["2026-12-31", "2026-12-31", "2026-12-31"], 4_333);
    expect(detail.reduce((s, x) => s + x.c, 0)).toBe(13_000);
    const q = vacationByQuincena([{ fromDate: "2026-12-31", toDate: "2026-12-31", inOpening: false, detail, payout: true }]);
    expect(q.get("2026-12-2")).toEqual({ days: 0, cents: 13_000, paidDays: 3 });
  });
});
