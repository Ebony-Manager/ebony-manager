import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./push", () => ({ adminClient: vi.fn() }));
vi.mock("./email-details", () => ({ noticeModel: vi.fn() }));
vi.mock("@/lib/email/blocks", () => ({ renderEmail: vi.fn() }));
vi.mock("@/lib/email/send", () => ({ sendEmail: vi.fn() }));

import { bulkStockNoticeIds } from "./email";

const at = "2026-12-04T23:17:08.123456+00:00";
const other = "2026-12-04T23:40:00.000000+00:00";

describe("bulkStockNoticeIds (avisos de existencias en lote no van por correo)", () => {
  it("3 o más agotados de la misma operación son un lote", () => {
    const notices = ["a", "b", "c"].map((id) => ({ id, type_key: "warehouse_out_stock", created_at: at }));
    expect(bulkStockNoticeIds(notices)).toEqual(new Set(["a", "b", "c"]));
  });

  it("un agotado del día a día (o dos juntos) sí va por correo", () => {
    const notices = [
      { id: "a", type_key: "warehouse_out_stock", created_at: at },
      { id: "b", type_key: "warehouse_out_stock", created_at: at },
      { id: "c", type_key: "warehouse_out_stock", created_at: other },
    ];
    expect(bulkStockNoticeIds(notices).size).toBe(0);
  });

  it("solo aplica a avisos de existencias", () => {
    const notices = ["a", "b", "c"].map((id) => ({ id, type_key: "orden_por_revisar", created_at: at }));
    expect(bulkStockNoticeIds(notices).size).toBe(0);
  });
});
