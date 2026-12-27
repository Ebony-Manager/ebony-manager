import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { enqueue, flushQueue, readQueue, type Queued } from "./punch-queue";

const punch = (clientId: string): Queued => ({ token: "enlace", photo: "data:image/jpeg;base64,/9j/", place: "Taller", data: { clientId, kind: "in" } });
const ids = () => readQueue().map((q) => q.data.clientId);
const EXPIRED = "Este enlace ya no sirve. Pide uno nuevo en la oficina.";

let store: Map<string, string>;
let full: boolean;
/** Lo que contesta el servidor a cada ponchada, por su clientId y su enlace. */
let server: (clientId: string, token: string) => Response | Promise<Response>;

beforeEach(() => {
  store = new Map();
  full = false;
  server = () => Response.json({ minutes: 420, reviewReason: null });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw new DOMException("lleno", "QuotaExceededError");
      store.set(k, v);
    },
  });
  vi.stubGlobal("fetch", async (url: string, init?: { body: FormData }) => (url.startsWith("data:") ? new Response("foto") : server(JSON.parse(String(init!.body.get("data"))).clientId, String(init!.body.get("token")))));
});
afterEach(() => vi.unstubAllGlobals());

describe("cola de ponchadas sin conexión", () => {
  it("la que el servidor recibió sale del celular", async () => {
    enqueue(punch("a"));
    expect(await flushQueue()).toEqual([]);
    expect(ids()).toEqual([]);
  });

  it("la rechazada (enlace reemplazado) se queda completa, con el motivo, y no frena a las demás", async () => {
    enqueue(punch("a"));
    enqueue(punch("b"));
    server = (id) => (id === "a" ? Response.json({ error: EXPIRED }, { status: 401 }) : Response.json({ minutes: 420 }));
    expect(await flushQueue()).toEqual([{ ...punch("a"), rejected: EXPIRED }]);
    expect(readQueue()).toEqual([{ ...punch("a"), rejected: EXPIRED }]);
  });

  it("la rechazada sube si después el servidor la acepta (enlace reactivado)", async () => {
    enqueue({ ...punch("a"), rejected: EXPIRED });
    expect(await flushQueue()).toEqual([]);
  });

  it("con el enlace reemplazado sube con el nuevo, pero solo lo de esa misma persona", async () => {
    enqueue({ ...punch("ana"), employeeId: "e1", rejected: EXPIRED });
    enqueue({ ...punch("beto"), employeeId: "e2" });
    server = (_id, token) => (token === "nuevo" ? Response.json({ minutes: 420 }) : Response.json({ error: EXPIRED }, { status: 401 }));
    await flushQueue({ token: "nuevo", employeeId: "e1" });
    expect(ids()).toEqual(["beto"]);
  });

  it("sin conexión o con el servidor caído sigue por subir, sin marcarse como rechazada", async () => {
    enqueue(punch("a"));
    enqueue(punch("b"));
    server = (id) => (id === "a" ? Promise.reject(new TypeError("sin red")) : Response.json({ error: "x" }, { status: 500 }));
    expect(await flushQueue()).toEqual([punch("a"), punch("b")]);
  });

  it("celular sin espacio: avisa que no la guardó y no toca las que ya estaban", () => {
    expect(enqueue(punch("a"))).toBe(true);
    full = true;
    expect(enqueue(punch("b"))).toBe(false);
    expect(ids()).toEqual(["a"]);
  });

  it("una ponchada hecha mientras otra sube no se pierde", async () => {
    enqueue(punch("a"));
    server = () => {
      enqueue(punch("b"));
      return Response.json({ minutes: 420 });
    };
    await flushQueue();
    expect(ids()).toEqual(["b"]);
  });
});
