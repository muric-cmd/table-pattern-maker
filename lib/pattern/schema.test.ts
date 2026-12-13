import { describe, expect, it } from "vitest";
import { area, docWith, rect, round, wall } from "./fixtures.test-utils";
import { DEFAULTS, GuestSchema, LIMITS, ObjectSchema, PatternDocSchema, emptyDoc } from "./schema";

const guests = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `G${i}` }));

describe("emptyDoc()", () => {
  it("returns the default 1000×600 room and parses", () => {
    expect(emptyDoc()).toEqual({ version: 1, room: { w: 1000, h: 600 }, objects: [] });
    expect(PatternDocSchema.safeParse(emptyDoc()).success).toBe(true);
  });

  it("returns a fresh object each call", () => {
    expect(emptyDoc()).not.toBe(emptyDoc());
  });
});

describe("PatternDocSchema", () => {
  it("accepts a doc with every object kind", () => {
    const doc = docWith([round("a", 0, 0, 1), rect("b", 100, 0, 2), wall("c", 0, 200), area("d", 300, 300)]);
    expect(PatternDocSchema.safeParse(doc).success).toBe(true);
  });

  it("rejects 301 objects but accepts 300", () => {
    const walls = (n: number) => Array.from({ length: n }, (_, i) => wall(`w${i}`, 0, 0));
    expect(PatternDocSchema.safeParse(docWith(walls(LIMITS.objects))).success).toBe(true);
    expect(PatternDocSchema.safeParse(docWith(walls(LIMITS.objects + 1))).success).toBe(false);
  });

  it("rejects 51 guests on a table but accepts 50", () => {
    const ok = { ...round("a", 0, 0, 1), guests: guests(50) };
    const bad = { ...round("a", 0, 0, 1), guests: guests(51) };
    expect(PatternDocSchema.safeParse(docWith([ok])).success).toBe(true);
    expect(PatternDocSchema.safeParse(docWith([bad])).success).toBe(false);
  });

  it("rejects a round table with w ≠ h", () => {
    expect(PatternDocSchema.safeParse(docWith([{ ...round("a", 0, 0, 1), h: 81 }])).success).toBe(false);
  });

  it("rejects duplicate table numbers", () => {
    expect(PatternDocSchema.safeParse(docWith([round("a", 0, 0, 1), rect("b", 200, 0, 1)])).success).toBe(false);
  });

  it("rejects duplicate object ids", () => {
    expect(PatternDocSchema.safeParse(docWith([round("a", 0, 0, 1), rect("a", 200, 0, 2)])).success).toBe(false);
  });

  it.each([0, 1.5, 10000, -1])("rejects table number %s", (n) => {
    expect(PatternDocSchema.safeParse(docWith([round("a", 0, 0, n)])).success).toBe(false);
  });

  it.each([1, 9999])("accepts table number %s", (n) => {
    expect(PatternDocSchema.safeParse(docWith([round("a", 0, 0, n)])).success).toBe(true);
  });

  it("rejects unknown keys on the doc, the room and objects", () => {
    expect(PatternDocSchema.safeParse({ ...emptyDoc(), extra: 1 }).success).toBe(false);
    expect(PatternDocSchema.safeParse({ ...emptyDoc(), room: { w: 1000, h: 600, z: 1 } }).success).toBe(false);
    const withExtraKey = { ...emptyDoc(), objects: [{ ...wall("a", 0, 0), color: "red" }] };
    expect(PatternDocSchema.safeParse(withExtraKey).success).toBe(false);
  });

  it("rejects a room outside min/max", () => {
    expect(PatternDocSchema.safeParse(docWith([], 299, 600)).success).toBe(false);
    expect(PatternDocSchema.safeParse(docWith([], 1000, 199)).success).toBe(false);
    expect(PatternDocSchema.safeParse(docWith([], 4001, 600)).success).toBe(false);
    expect(PatternDocSchema.safeParse(docWith([], 300, 4001)).success).toBe(false);
  });

  it("rejects a version other than 1 and non-finite coordinates", () => {
    expect(PatternDocSchema.safeParse({ ...emptyDoc(), version: 2 }).success).toBe(false);
    expect(PatternDocSchema.safeParse(docWith([wall("a", Infinity, 0)])).success).toBe(false);
  });

  it("accepts fractional coordinates", () => {
    expect(PatternDocSchema.safeParse(docWith([wall("a", 1.5, 2.25)])).success).toBe(true);
  });
});

describe("ObjectSchema", () => {
  it("rejects a table name over 40 chars", () => {
    expect(ObjectSchema.safeParse({ ...rect("a", 0, 0, 1), name: "x".repeat(41) }).success).toBe(false);
    expect(ObjectSchema.safeParse({ ...rect("a", 0, 0, 1), name: "x".repeat(40) }).success).toBe(true);
  });

  it("rejects a blank or too long area label", () => {
    expect(ObjectSchema.safeParse({ ...area("a", 0, 0), label: "   " }).success).toBe(false);
    expect(ObjectSchema.safeParse({ ...area("a", 0, 0), label: "x".repeat(41) }).success).toBe(false);
  });

  it("rejects an unknown kind", () => {
    expect(ObjectSchema.safeParse({ ...wall("a", 0, 0), kind: "stage" }).success).toBe(false);
  });
});

describe("GuestSchema", () => {
  it("rejects a whitespace-only name", () => {
    expect(GuestSchema.safeParse({ id: "g", name: "   " }).success).toBe(false);
  });

  it("trims the name and note", () => {
    expect(GuestSchema.parse({ id: "g", name: " Ana ", note: " veg " })).toEqual({ id: "g", name: "Ana", note: "veg" });
  });

  it("enforces the name and note length limits", () => {
    expect(GuestSchema.safeParse({ id: "g", name: "x".repeat(81) }).success).toBe(false);
    expect(GuestSchema.safeParse({ id: "g", name: "x".repeat(80), note: "y".repeat(200) }).success).toBe(true);
    expect(GuestSchema.safeParse({ id: "g", name: "x", note: "y".repeat(201) }).success).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(GuestSchema.safeParse({ id: "g", name: "Ana", age: 18 }).success).toBe(false);
  });
});

describe("constants", () => {
  it("match the PRD defaults", () => {
    expect(DEFAULTS).toEqual({
      round: { w: 80, h: 80 },
      rect: { w: 120, h: 60 },
      wall: { w: 200, h: 16 },
      area: { w: 160, h: 100 },
    });
  });
});
