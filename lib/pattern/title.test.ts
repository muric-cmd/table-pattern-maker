import { describe, expect, it } from "vitest";
import { PatternIdSchema, TitleSchema, parseTitle } from "./title";

describe("TitleSchema", () => {
  it("trims surrounding spaces", () => {
    expect(TitleSchema.parse("  Birthday  ")).toBe("Birthday");
  });

  it.each(["", "   "])("rejects a blank title %j", (value) => {
    expect(TitleSchema.safeParse(value).success).toBe(false);
  });

  it("accepts exactly 80 characters", () => {
    expect(TitleSchema.safeParse("a".repeat(80)).success).toBe(true);
  });

  it("rejects 81 characters", () => {
    expect(TitleSchema.safeParse("a".repeat(81)).success).toBe(false);
  });

  it("rejects a non-string", () => {
    expect(TitleSchema.safeParse(null).success).toBe(false);
  });
});

describe("PatternIdSchema", () => {
  it("accepts a valid UUID", () => {
    expect(PatternIdSchema.safeParse("3f1c2b8e-7d4a-4c1e-9b2f-0a6d5e4c3b21").success).toBe(true);
  });

  it("rejects a non-UUID", () => {
    expect(PatternIdSchema.safeParse("123").success).toBe(false);
  });
});

describe("parseTitle", () => {
  it("returns the trimmed title", () => {
    expect(parseTitle(" Garden party ")).toEqual({ ok: true, title: "Garden party" });
  });

  it.each([[""], ["   "], [null]])("maps a blank or missing title %j to titleRequired", (value) => {
    expect(parseTitle(value)).toEqual({ ok: false, error: "dashboard.error.titleRequired" });
  });

  it("maps a long title to titleTooLong", () => {
    expect(parseTitle("a".repeat(81))).toEqual({ ok: false, error: "dashboard.error.titleTooLong" });
  });
});
