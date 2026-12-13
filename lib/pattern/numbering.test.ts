import { describe, expect, it } from "vitest";
import { area, docWith, rect, round, wall } from "./fixtures.test-utils";
import { isNumberTaken, isValidTableNumber, nextTableNumber } from "./numbering";

describe("nextTableNumber()", () => {
  it("returns max + 1 for tables 1, 2, 5", () => {
    const doc = docWith([round("a", 0, 0, 1), rect("b", 100, 0, 5), round("c", 300, 0, 2), wall("w", 0, 300)]);
    expect(nextTableNumber(doc)).toBe(6);
  });

  it("returns 1 when there are no tables", () => {
    expect(nextTableNumber(docWith([wall("w", 0, 0), area("a", 300, 300)]))).toBe(1);
  });
});

describe("isNumberTaken()", () => {
  const doc = docWith([round("a", 0, 0, 1), rect("b", 100, 0, 2)]);

  it("detects a taken number", () => {
    expect(isNumberTaken(doc, 2)).toBe(true);
    expect(isNumberTaken(doc, 3)).toBe(false);
  });

  it("ignores the table with ignoreId", () => {
    expect(isNumberTaken(doc, 2, "b")).toBe(false);
    expect(isNumberTaken(doc, 2, "a")).toBe(true);
  });
});

describe("isValidTableNumber()", () => {
  it.each([
    [0, false],
    [1, true],
    [9999, true],
    [10000, false],
    [1.5, false],
    [-3, false],
    [Number.NaN, false],
  ])("%s → %s", (n, ok) => {
    expect(isValidTableNumber(n)).toBe(ok);
  });
});
