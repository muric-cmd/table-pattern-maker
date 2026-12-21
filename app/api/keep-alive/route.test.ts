// @vitest-environment node
import { connection } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { GET } from "./route";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(async () => undefined),
}));

type RpcResult = { data: unknown; error: { message: string; code: string } | null };

function mockRpc(rpc: (fn: string, args: Record<string, unknown>) => Promise<RpcResult>) {
  const spy = vi.fn(rpc);
  vi.mocked(createClient).mockResolvedValue({ rpc: spy } as unknown as Awaited<ReturnType<typeof createClient>>);
  return spy;
}

describe("GET /api/keep-alive", () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset();
    vi.mocked(connection).mockClear();
  });

  it("pings get_shared_pattern once and answers 200 { ok: true } with no-store", async () => {
    const rpc = mockRpc(async () => ({ data: null, error: null }));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("get_shared_pattern", { p_token: "keep-alive" });
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("answers 503 { ok: false } on an RPC error without leaking its text", async () => {
    mockRpc(async () => ({ data: null, error: { message: "secret db detail", code: "PGRST301" } }));
    const response = await GET();
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({ ok: false });
    expect(body).not.toContain("secret db detail");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers 503 { ok: false } when the RPC throws", async () => {
    mockRpc(async () => {
      throw new Error("network down");
    });
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false });
  });
});
