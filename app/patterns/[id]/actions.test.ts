import { beforeEach, describe, expect, it, vi } from "vitest";
import { docWith, round } from "@/lib/pattern/fixtures.test-utils";
import { createClient } from "@/lib/supabase/server";
import { saveDoc } from "./actions";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const ID = "3f1c2b8e-7d4a-4c1e-9b2f-0a6d5e4c3b21";

type UpdateResult = { data: { id: string }[] | null; error: { message: string } | null };

function mockSupabase(user: { id: string } | null, result: UpdateResult = { data: [{ id: ID }], error: null }) {
  const select = vi.fn(async () => result);
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  const client = { auth: { getUser: vi.fn(async () => ({ data: { user }, error: null })) }, from };
  vi.mocked(createClient).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);
  return { from, update, eq, select };
}

const USER = { id: "user-a" };
const VALID = docWith([round("t1", 100, 100, 1)]);

describe("saveDoc", () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset();
  });

  it("returns auth without a user and writes nothing", async () => {
    const db = mockSupabase(null);
    expect(await saveDoc(ID, VALID)).toEqual({ ok: false, reason: "auth" });
    expect(db.from).not.toHaveBeenCalled();
  });

  it("returns notFound for a malformed id", async () => {
    const db = mockSupabase(USER);
    expect(await saveDoc("not-a-uuid", VALID)).toEqual({ ok: false, reason: "notFound" });
    expect(db.from).not.toHaveBeenCalled();
  });

  it("returns invalid for 301 objects and writes nothing", async () => {
    const db = mockSupabase(USER);
    const objects = Array.from({ length: 301 }, (_, i) => round(`t${i}`, 0, 0, i + 1));
    expect(await saveDoc(ID, docWith(objects))).toEqual({ ok: false, reason: "invalid" });
    expect(db.from).not.toHaveBeenCalled();
  });

  it("returns invalid for an unknown key and writes nothing", async () => {
    const db = mockSupabase(USER);
    expect(await saveDoc(ID, { ...VALID, extra: true })).toEqual({ ok: false, reason: "invalid" });
    expect(db.from).not.toHaveBeenCalled();
  });

  it("returns notFound when no row was updated", async () => {
    mockSupabase(USER, { data: [], error: null });
    expect(await saveDoc(ID, VALID)).toEqual({ ok: false, reason: "notFound" });
  });

  it("returns server on a database error", async () => {
    mockSupabase(USER, { data: null, error: { message: "check constraint" } });
    expect(await saveDoc(ID, VALID)).toEqual({ ok: false, reason: "server" });
  });

  it("writes the parsed doc to the row with this id", async () => {
    const db = mockSupabase(USER);
    const padded = docWith([{ ...round("t1", 100, 100, 1), name: "  Family  " }]);
    expect(await saveDoc(ID, padded)).toEqual({ ok: true });
    expect(db.from).toHaveBeenCalledWith("patterns");
    expect(db.update).toHaveBeenCalledWith({ doc: docWith([{ ...round("t1", 100, 100, 1), name: "Family" }]) });
    expect(db.eq).toHaveBeenCalledWith("id", ID);
    expect(db.select).toHaveBeenCalledWith("id");
  });
});
