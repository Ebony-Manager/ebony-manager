import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { moneyCard, noticeModel } from "./email-details";

const id = "f8e05b8a-093e-4ceb-9e4c-c3dc9607dae1";
const row = { request_type: "prestamo", person_id: "p1", person_kind: "contractor", first_name: "Ana", last_name: "Pérez", amount_cents: 20000, deduct_cents: 24000, installments: 6, reason: "Arreglo del carro", created_at: "2026-12-27T12:35:00Z", approved_cents: null };
/** Base de mentira: cada tabla devuelve una sola fila. */
const db = (rows: Record<string, unknown>) =>
  ({ from: (t: string) => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: rows[t] ?? null }) }; return q; } }) as unknown as Parameters<typeof noticeModel>[0];
const notice = { typeKey: "dinero_solicitud", module: "planilla", title: "Solicitud de dinero por aprobar", body: "Ana Pérez · Préstamo · $200.00", href: "/personal/pagos", actorId: null, actorName: null, dedupeKey: `dinero_solicitud:${id}` };

describe("correo de solicitud de dinero", () => {
  it("cada dato en su renglón, no en una línea de texto", async () => {
    const m = await noticeModel(db({ money_requests: row }), "https://x", notice);
    expect(m.by).toMatchObject({ name: "Ana Pérez", label: "Contratista" });
    expect(m.cardTitle).toMatchObject({ label: "Préstamo", text: "$200.00" });
    expect(m.facts?.map((f) => `${f.label}: ${f.value}`)).toEqual(["Paga en total: $240.00", "Se descuenta: $40.00 × 6 quincenas", "Pidió el: 27 dic"]);
    expect(m.note?.text).toBe("Arreglo del carro");
    expect(m.lead).toBeNull();
  });
  it("si no encuentra la solicitud, queda el texto del aviso", async () => {
    expect((await noticeModel(db({}), "https://x", notice)).lead).toBe(notice.body);
  });
  it("adelanto: una sola vez y sin recargo", () => {
    expect(moneyCard({ type: "adelanto", amountCents: 5000, totalCents: 5000, installments: 1 }).facts.map((f) => f.value)).toEqual(["$50.00, una sola vez"]);
  });
});
