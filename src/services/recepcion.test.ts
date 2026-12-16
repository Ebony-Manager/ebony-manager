import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/notifications/push", () => ({ adminClient: vi.fn() }));
import { itemsByArea } from "./recepcion";

describe("itemsByArea", () => {
  it("agrupa por área sin repetir y deja solos los sin área", () => {
    expect(
      itemsByArea([
        { name: "Cama full", area: "Recamara 1" },
        { name: "Cama full", area: "Recamara 1" },
        { name: "Respaldares", area: "Recamara 1 " },
        { name: "Mueble TV", area: " " },
        { name: "Bar", area: null },
      ]),
    ).toEqual(["Recamara 1: Cama full, Respaldares", "Mueble TV, Bar"]);
  });
});
