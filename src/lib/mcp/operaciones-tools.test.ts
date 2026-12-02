import { describe, expect, it, vi } from "vitest";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

vi.mock("server-only", () => ({}));
const tal = vi.hoisted(() => ({ getWorkOrders: vi.fn(), getTallerPeople: vi.fn(), getTallerPainters: vi.fn() }));
vi.mock("@/services/taller", () => tal);
vi.mock("@/services/inspections", () => ({}));
vi.mock("@/lib/integrations/record", () => ({ recordRun: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn().mockResolvedValue({}) }));

import { registerOperacionesTools } from "./operaciones-tools";
import type { McpUser } from "./auth";

async function connect(modules: string[]) {
  const server = new McpServer({ name: "t", version: "1" });
  registerOperacionesTools(server, { id: "u1", email: "a@b.c", clientId: null, profile: { role: "vendedor", modules } } as unknown as McpUser);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "c", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}
const json = (r: unknown) => JSON.parse((r as { content: { text: string }[] }).content[0].text);

const sample = (id: string, status: "por_hacer" | "listo", doneAt: string | null, kind = "sherwin_williams") => ({
  id, name: `Color ${id}`, kind, veneerTypeId: null, officialCode: `SW ${id}`, sortOrder: 0, status, doneAt, hex: null,
});
const order = (id: string, status: string, samples: ReturnType<typeof sample>[]) => ({
  id, kind: "muestra", title: `Muestras ${id}`, projectId: "p1", projectName: "Golden Palace", assigneeId: null, assigneeContractorId: "c9",
  requestedBy: null, status, dueDate: null, startedAt: null, doneAt: null, notes: null, createdAt: "", files: [], samples,
});

describe("MCP · trabajos del taller", () => {
  it("cada muestra con su estado; por defecto solo lo que no está listo", async () => {
    tal.getWorkOrders.mockResolvedValue([
      order("w1", "en_proceso", [sample("1", "listo", "2026-11-28T15:00:00Z"), sample("2", "por_hacer", null, "igualar")]),
      order("w2", "listo", [sample("3", "listo", "2026-11-20T10:00:00Z")]),
    ]);
    tal.getTallerPeople.mockResolvedValue([]);
    tal.getTallerPainters.mockResolvedValue([{ contractorId: "c9", name: "Pedro Pintor" }]);
    const client = await connect(["taller"]);
    const d = json(await client.callTool({ name: "trabajos_taller", arguments: {} }));
    expect(d.cantidad).toBe(1);
    expect(d.trabajos[0]).toMatchObject({ estado: "En proceso", responsable: "Pedro Pintor", muestras_listas: "1 de 2" });
    expect(d.trabajos[0].muestras).toEqual([
      { muestra: "Color 1", tipo: "Sherwin-Williams", codigo: "SW 1", estado: "Lista", lista_el: "2026-11-28" },
      { muestra: "Color 2", tipo: "Igualar pieza del cliente", codigo: "SW 2", estado: "Por hacer", lista_el: null },
    ]);
    const all = json(await client.callTool({ name: "trabajos_taller", arguments: { todos: true } }));
    expect(all.cantidad).toBe(2);
  });
});
