import { beforeEach, describe, expect, it, vi } from "vitest";
import { SHARE_TOKEN_RE } from "@/lib/pattern/share";
import { createClient } from "@/lib/supabase/server";
import { regenerateLink, setSharing, setShowNotes } from "./share-actions";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const ID = "3f1c2b8e-7d4a-4c1e-9b2f-0a6d5e4c3b21";
const TOKEN = "Ab3-_xYz09KLmn-_PqRsT_uv";
const USER = { id: "user-a" };

type Row = { share_enabled: boolean; share_token: string; show_notes: boolean };
type UpdateResult = { data: Row[] | null; error: { message: string } | null };

const ROW: Row = { share_enabled: true, share_token: TOKEN, show_notes: false };

function mockSupabase(user: { id: string } | null, result: UpdateResult = { data: [ROW], error: null }) {
  const select = vi.fn(async () => result);
  const eq = vi.fn(() => ({ select }));
  const update = vi.fn<(values: Record<string, unknown>) => { eq: typeof eq }>(() => ({ eq }));
  const from = vi.fn(() => ({ update }));
  const client = { auth: { getUser: vi.fn(async () => ({ data: { user }, error: null })) }, from };
  vi.mocked(createClient).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);
  return { from, update, eq, select };
}

function sent(db: ReturnType<typeof mockSupabase>, call = 0): Record<string, unknown> {
  return db.update.mock.calls[call][0];
}

const ALL_ACTIONS = [
  ["setSharing", () => setSharing(ID, true)],
  ["setShowNotes", () => setShowNotes(ID, true)],
  ["regenerateLink", () => regenerateLink(ID)],
] as const;

describe("share actions", () => {
  beforeEach(() => {
    vi.mocked(createClient).mockReset();
  });

  it.each(ALL_ACTIONS)("%s returns auth without a user and touches nothing", async (_name, run) => {
    const db = mockSupabase(null);
    expect(await run()).toEqual({ ok: false, reason: "auth" });
    expect(db.from).not.toHaveBeenCalled();
  });

  it("returns notFound for a malformed id and invalid for a non-boolean, without a DB call", async () => {
    const db = mockSupabase(USER);
    expect(await setSharing("not-a-uuid", true)).toEqual({ ok: false, reason: "notFound" });
    expect(await setShowNotes("not-a-uuid", true)).toEqual({ ok: false, reason: "notFound" });
    expect(await regenerateLink("not-a-uuid")).toEqual({ ok: false, reason: "notFound" });
    expect(await setSharing(ID, "yes")).toEqual({ ok: false, reason: "invalid" });
    expect(await setShowNotes(ID, 1)).toEqual({ ok: false, reason: "invalid" });
    expect(await setSharing(ID, undefined)).toEqual({ ok: false, reason: "invalid" });
    expect(db.from).not.toHaveBeenCalled();
  });

  it("setSharing(true) sends exactly { share_enabled: true } to this row", async () => {
    const db = mockSupabase(USER);
    await setSharing(ID, true);
    expect(db.from).toHaveBeenCalledWith("patterns");
    expect(sent(db)).toEqual({ share_enabled: true });
    expect(db.eq).toHaveBeenCalledWith("id", ID);
    expect(db.select).toHaveBeenCalledWith("share_enabled, share_token, show_notes");
  });

  it("setSharing(false) turns it off and replaces the token in the same update (D2)", async () => {
    const db = mockSupabase(USER);
    await setSharing(ID, false);
    const values = sent(db);
    expect(Object.keys(values).sort()).toEqual(["share_enabled", "share_token"]);
    expect(values.share_enabled).toBe(false);
    expect(values.share_token).toMatch(SHARE_TOKEN_RE);
  });

  it("regenerateLink sends only a new valid token, different each call", async () => {
    const db = mockSupabase(USER);
    await regenerateLink(ID);
    await regenerateLink(ID);
    expect(Object.keys(sent(db, 0))).toEqual(["share_token"]);
    expect(sent(db, 0).share_token).toMatch(SHARE_TOKEN_RE);
    expect(sent(db, 1).share_token).toMatch(SHARE_TOKEN_RE);
    expect(sent(db, 1).share_token).not.toBe(sent(db, 0).share_token);
  });

  it("setShowNotes(true) sends only { show_notes: true }", async () => {
    const db = mockSupabase(USER);
    await setShowNotes(ID, true);
    expect(sent(db)).toEqual({ show_notes: true });
  });

  it("returns notFound for 0 rows and server for a DB error", async () => {
    mockSupabase(USER, { data: [], error: null });
    expect(await setSharing(ID, true)).toEqual({ ok: false, reason: "notFound" });
    mockSupabase(USER, { data: null, error: { message: "duplicate key" } });
    expect(await regenerateLink(ID)).toEqual({ ok: false, reason: "server" });
  });

  it("returns the row's real state in camelCase", async () => {
    mockSupabase(USER, { data: [{ share_enabled: true, share_token: TOKEN, show_notes: true }], error: null });
    expect(await setShowNotes(ID, true)).toEqual({
      ok: true,
      state: { shareEnabled: true, shareToken: TOKEN, showNotes: true },
    });
  });
});
