import { afterEach, describe, expect, it, vi } from "vitest";
import { newId } from "./id";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("newId()", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns unique v4 UUIDs", () => {
    const a = newId();
    expect(a).toMatch(UUID_V4);
    expect(newId()).not.toBe(a);
  });

  it("falls back to getRandomValues when randomUUID is unavailable (plain-http LAN testing)", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    expect(newId()).toMatch(UUID_V4);
  });
});
