import { describe, expect, it } from "vitest";
import { docWith, round } from "./fixtures.test-utils";
import { SHARE_TOKEN_RE, ShareTokenSchema, SharedPatternSchema, newShareToken, shareUrl } from "./share";

function base64urlBytes(token: string): number {
  return Buffer.from(token, "base64url").length;
}

// The 0001 column default: translate(encode(gen_random_bytes(18), 'base64'), '+/', '-_').
const DB_DEFAULT_SHAPED = "Ab3-_xYz09KLmn-_PqRsT_uv";

describe("newShareToken", () => {
  it("makes a 24-char base64url token of 18 bytes", () => {
    const token = newShareToken();
    expect(token).toMatch(SHARE_TOKEN_RE);
    expect(token).toHaveLength(24);
    expect(base64urlBytes(token)).toBe(18);
  });

  it("gives 1 000 distinct values in 1 000 calls", () => {
    const tokens = new Set(Array.from({ length: 1000 }, newShareToken));
    expect(tokens.size).toBe(1000);
  });
});

describe("ShareTokenSchema", () => {
  it("accepts a token shaped like the DB default, with - and _", () => {
    expect(DB_DEFAULT_SHAPED).toHaveLength(24);
    expect(ShareTokenSchema.safeParse(DB_DEFAULT_SHAPED).success).toBe(true);
  });

  it.each([
    ["23 chars", "a".repeat(23)],
    ["25 chars", "a".repeat(25)],
    ["a plus", `${"a".repeat(23)}+`],
    ["a slash", `${"a".repeat(23)}/`],
    ["padding", `${"a".repeat(23)}=`],
    ["a space", `${"a".repeat(23)} `],
    ["empty", ""],
  ])("rejects %s", (_label, value) => {
    expect(ShareTokenSchema.safeParse(value).success).toBe(false);
  });
});

describe("shareUrl", () => {
  it("joins the origin and /v/<token>", () => {
    expect(shareUrl("https://x.app", DB_DEFAULT_SHAPED)).toBe(`https://x.app/v/${DB_DEFAULT_SHAPED}`);
  });
});

describe("SharedPatternSchema", () => {
  const table = { ...round("t1", 100, 100, 1), guests: [{ id: "g1", name: "Ana", note: "vegetarian" }] };

  it("maps a valid RPC result to { title, doc, showNotes }", () => {
    const doc = docWith([table]);
    expect(SharedPatternSchema.parse({ title: "Party", doc, show_notes: true })).toEqual({
      title: "Party",
      doc,
      showNotes: true,
    });
  });

  it("accepts guests without a note key (stripped in SQL)", () => {
    const doc = docWith([{ ...table, guests: [{ id: "g1", name: "Ana" }] }]);
    const result = SharedPatternSchema.safeParse({ title: "Party", doc, show_notes: false });
    expect(result.success).toBe(true);
  });

  it("rejects a bad doc, a missing title and a title over 80 chars", () => {
    const doc = docWith([table]);
    expect(SharedPatternSchema.safeParse({ title: "Party", doc: { version: 2 }, show_notes: false }).success).toBe(false);
    expect(SharedPatternSchema.safeParse({ doc, show_notes: false }).success).toBe(false);
    expect(SharedPatternSchema.safeParse({ title: "x".repeat(81), doc, show_notes: false }).success).toBe(false);
    expect(SharedPatternSchema.safeParse({ title: "Party", doc }).success).toBe(false);
  });
});
