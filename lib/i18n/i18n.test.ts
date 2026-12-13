import { describe, expect, it } from "vitest";
import { interpolate, t } from "./index";

describe("t()", () => {
  it("returns the English string for a key", () => {
    expect(t("app.name")).toBe("Table Pattern Maker");
  });

  it("returns the string unchanged when vars are given but unused", () => {
    expect(t("app.name", { name: "x" })).toBe("Table Pattern Maker");
  });
});

describe("interpolate()", () => {
  it("replaces every {var} placeholder with strings and numbers", () => {
    expect(
      interpolate("{name} has {count} guests, {name}!", { name: "Ana", count: 3 }),
    ).toBe("Ana has 3 guests, Ana!");
  });

  it("leaves unknown placeholders untouched", () => {
    expect(interpolate("Hi {missing}", { other: 1 })).toBe("Hi {missing}");
  });

  it("returns the template when no vars are given", () => {
    expect(interpolate("Hi {name}")).toBe("Hi {name}");
  });
});
