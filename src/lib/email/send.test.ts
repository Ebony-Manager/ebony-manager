import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { retryAfterMs, sendEmail } from "./send";

const msg = { to: ["a@example.com"], subject: "Hola", html: "<p>Hola</p>", text: "Hola" };

describe("retryAfterMs", () => {
  it("usa el Retry-After de Resend, entre 1 y 5 s", () => {
    expect(retryAfterMs("2")).toBe(2_000);
    expect(retryAfterMs(null)).toBe(1_000);
    expect(retryAfterMs("0")).toBe(1_000);
    expect(retryAfterMs("abc")).toBe(1_000);
    expect(retryAfterMs("60")).toBe(5_000);
  });
});

describe("sendEmail con Resend al límite (429)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("RESEND_FROM", "Ebony <inventario@example.com>");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("espera y reintenta hasta que sale", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "retry-after": "1" } }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const done = sendEmail(msg);
    await vi.runAllTimersAsync();
    await expect(done).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("se rinde tras 3 reintentos", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const done = sendEmail(msg);
    await vi.runAllTimersAsync();
    await expect(done).resolves.toEqual({ ok: false, error: "Resend respondió 429" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("otros errores no se reintentan", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 422 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(sendEmail(msg)).resolves.toEqual({ ok: false, error: "Resend respondió 422" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
