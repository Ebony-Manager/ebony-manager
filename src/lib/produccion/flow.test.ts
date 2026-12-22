import { describe, expect, it } from "vitest";

import { DEFAULT_CHECKLISTS, PRODUCTION_STATUSES, checklistPoints, groupByArea, nextStatus, parseChecklist, parseChecklists, previousStatus, type ProductionStatus } from "./flow";

const walk = (hasPaint: boolean) => {
  const seen: ProductionStatus[] = ["recibida"];
  for (let s = nextStatus("recibida", hasPaint); s; s = nextStatus(s, hasPaint)) seen.push(s);
  return seen;
};

describe("recorrido de la orden", () => {
  it("pasa por pintura solo si algún ítem lleva", () => {
    expect(walk(true)).toEqual(["recibida", "en_armado", "en_pintura", "en_embalaje", "en_instalacion", "instalada"]);
    expect(walk(false)).toEqual(["recibida", "en_armado", "en_embalaje", "en_instalacion", "instalada"]);
    expect(nextStatus("pedida", true)).toBeNull();
  });
  it("devolver deshace exactamente el último paso", () => {
    for (const hasPaint of [true, false])
      for (const s of PRODUCTION_STATUSES) {
        const next = nextStatus(s, hasPaint);
        if (next) expect(previousStatus(next, s === "en_pintura" ? "en_pintura" : "en_armado")).toBe(s);
      }
    expect(previousStatus("recibida", null)).toBeNull();
  });
});

describe("checklists", () => {
  it("lee el mensaje de WhatsApp tal cual, con casillas y grupos", () => {
    expect(parseChecklist("☐ *Suelto*\n\n_El mueble_\n☐ *Medidas* bien\n2. Limpio\n_Vacío_")).toEqual([
      { title: null, points: ["*Suelto*"] },
      { title: "El mueble", points: ["*Medidas* bien", "Limpio"] },
    ]);
  });
  it("los de siempre: 10 puntos cada uno, y vuelven si lo guardado quedó vacío", () => {
    expect(checklistPoints(DEFAULT_CHECKLISTS.pintura)).toHaveLength(10);
    expect(checklistPoints(DEFAULT_CHECKLISTS.embalaje)).toHaveLength(10);
    expect(parseChecklists({ pintura: "Uno", embalaje: "  " })).toEqual({ pintura: "Uno", embalaje: DEFAULT_CHECKLISTS.embalaje });
  });
});

describe("groupByArea", () => {
  it("agrupa por área sin repetir y junta lo que lleva cada uno", () => {
    const items = [
      { name: "Cama full", area: "Recamara 1", f: ["led"] },
      { name: "Cama full", area: "Recamara 1 ", f: ["metal"] },
      { name: "Bar", area: "", f: [] },
    ];
    expect(groupByArea(items, (a, b) => ({ ...a, f: [...a.f, ...b.f] }))).toEqual([
      { area: "Recamara 1", items: [{ name: "Cama full", area: "Recamara 1", f: ["led", "metal"] }] },
      { area: "", items: [{ name: "Bar", area: "", f: [] }] },
    ]);
  });
});
