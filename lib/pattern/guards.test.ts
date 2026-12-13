import { describe, expect, it } from "vitest";
import { area, docWith, round } from "./fixtures.test-utils";
import { canAddGuest } from "./guards";

const withGuests = (n: number) => ({
  ...round("t", 0, 0, 1),
  guests: Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `G${i}` })),
});

describe("canAddGuest()", () => {
  it("is true below 50 guests", () => {
    expect(canAddGuest(docWith([withGuests(49)]), "t")).toBe(true);
  });

  it("is false at 50 guests", () => {
    expect(canAddGuest(docWith([withGuests(50)]), "t")).toBe(false);
  });

  it("is false for an unknown table", () => {
    expect(canAddGuest(docWith([withGuests(0)]), "nope")).toBe(false);
  });

  it("is false for an object that is not a table", () => {
    expect(canAddGuest(docWith([area("a", 0, 0)]), "a")).toBe(false);
  });
});
