import { describe, expect, it } from "vitest";

import { ThumbCache } from "./thumb-cache";

const bytes = (n: number) => new Uint8Array(n);

describe("ThumbCache", () => {
  it("devuelve lo guardado", () => {
    const c = new ThumbCache();
    c.set("a", bytes(10));
    expect(c.get("a")?.byteLength).toBe(10);
    expect(c.get("b")).toBeUndefined();
  });

  it("borra lo que lleva más tiempo sin pedirse cuando se llena", () => {
    const c = new ThumbCache(2);
    c.set("a", bytes(1));
    c.set("b", bytes(1));
    c.get("a");
    c.set("c", bytes(1));
    expect(c.get("a")).toBeDefined();
    expect(c.get("b")).toBeUndefined();
    expect(c.size).toBe(2);
  });

  it("respeta el tope de memoria", () => {
    const c = new ThumbCache(100, 25);
    c.set("a", bytes(10));
    c.set("b", bytes(10));
    c.set("c", bytes(10));
    expect(c.get("a")).toBeUndefined();
    expect(c.size).toBe(2);
    c.set("enorme", bytes(30));
    expect(c.get("enorme")).toBeUndefined();
  });
});
