import { describe, expect, it } from "vitest";
import { area, docWith, rect, round, wall } from "./fixtures.test-utils";
import { canPlace, clampToRoom, findFreeSpot, insideRoom, overlaps } from "./geometry";

describe("overlaps()", () => {
  it("returns false for touching rects", () => {
    expect(overlaps(wall("a", 0, 0, 100, 100), wall("b", 100, 0, 100, 100))).toBe(false);
    expect(overlaps(wall("a", 0, 0, 100, 100), wall("b", 0, 100, 100, 100))).toBe(false);
  });

  it("returns true for rects overlapping by 1", () => {
    expect(overlaps(wall("a", 0, 0, 100, 100), wall("b", 99, 0, 100, 100))).toBe(true);
  });

  it("returns false for separated rects", () => {
    expect(overlaps(wall("a", 0, 0, 100, 100), wall("b", 300, 300, 100, 100))).toBe(false);
  });

  it("returns false for two circles touching", () => {
    expect(overlaps(round("a", 0, 0, 1), round("b", 80, 0, 2))).toBe(false);
  });

  it("returns true for two circles overlapping", () => {
    expect(overlaps(round("a", 0, 0, 1), round("b", 79, 0, 2))).toBe(true);
  });

  it("returns false for diagonal circles whose boxes overlap", () => {
    expect(overlaps(round("a", 0, 0, 1), round("b", 60, 60, 2))).toBe(false);
  });

  it("returns false for a circle in a rect's corner gap", () => {
    // Circle centre (40,40) r=40; rect corner at (70,70): distance ≈ 42.4 > 40, boxes overlap.
    const c = round("c", 0, 0, 1);
    const r = rect("r", 70, 70, 2);
    expect(overlaps(c, r)).toBe(false);
    expect(overlaps(r, c)).toBe(false);
  });

  it("returns true for a real circle–rect overlap", () => {
    expect(overlaps(round("c", 0, 0, 1), rect("r", 60, 30, 2))).toBe(true);
    expect(overlaps(rect("r", 60, 30, 2), round("c", 0, 0, 1))).toBe(true);
  });

  it("returns false for a circle touching a rect edge", () => {
    expect(overlaps(round("c", 0, 0, 1), rect("r", 80, 0, 2))).toBe(false);
  });
});

describe("insideRoom() / clampToRoom()", () => {
  const room = { w: 1000, h: 600 };

  it("accepts an object touching the room edges", () => {
    expect(insideRoom(wall("a", 0, 0, 1000, 600), room)).toBe(true);
  });

  it("rejects an object partly outside", () => {
    expect(insideRoom(wall("a", -1, 0), room)).toBe(false);
    expect(insideRoom(wall("a", 0, -1), room)).toBe(false);
    expect(insideRoom(wall("a", 801, 0), room)).toBe(false);
    expect(insideRoom(wall("a", 0, 585), room)).toBe(false);
  });

  it("clamps x/y into the room and returns a copy", () => {
    const w = wall("a", 900, -50);
    const clamped = clampToRoom(w, room);
    expect(clamped).toEqual({ ...w, x: 800, y: 0 });
    expect(clamped).not.toBe(w);
    expect(w.x).toBe(900);
  });
});

describe("canPlace()", () => {
  it("allows wall vs wall overlap", () => {
    expect(canPlace(docWith([wall("a", 100, 100)]), wall("b", 150, 100))).toBe(true);
  });

  it("rejects wall vs area overlap", () => {
    expect(canPlace(docWith([area("a", 100, 100)]), wall("b", 150, 120))).toBe(false);
    expect(canPlace(docWith([wall("b", 150, 120)]), area("a", 100, 100))).toBe(false);
  });

  it("rejects area vs area overlap", () => {
    expect(canPlace(docWith([area("a", 100, 100)]), area("b", 150, 120))).toBe(false);
  });

  it("rejects a table on a NO SPACE area", () => {
    expect(canPlace(docWith([area("a", 100, 100, true)]), round("t", 120, 110, 1))).toBe(false);
  });

  it("rejects a table on a normal area", () => {
    expect(canPlace(docWith([area("a", 100, 100, false)]), round("t", 120, 110, 1))).toBe(false);
  });

  it("allows a table touching an area", () => {
    expect(canPlace(docWith([area("a", 100, 100)]), rect("t", 260, 100, 1))).toBe(true);
  });

  it("rejects an object partly outside the room", () => {
    expect(canPlace(docWith([]), rect("t", 950, 0, 1))).toBe(false);
  });

  it("ignores the object with ignoreId (itself)", () => {
    const t = rect("t", 100, 100, 1);
    const doc = docWith([t]);
    const moved = { ...t, x: 110 };
    expect(canPlace(doc, moved)).toBe(false);
    expect(canPlace(doc, moved, "t")).toBe(true);
  });
});

describe("findFreeSpot()", () => {
  it("centres the object at near in an empty room", () => {
    expect(findFreeSpot(docWith([]), rect("t", 0, 0, 1), { x: 500, y: 300 })).toEqual({ x: 440, y: 270 });
  });

  it("rounds a fractional near", () => {
    expect(findFreeSpot(docWith([]), rect("t", 0, 0, 1), { x: 500.4, y: 300.6 })).toEqual({ x: 440, y: 271 });
  });

  it("clamps the object inside when near is at the edge", () => {
    expect(findFreeSpot(docWith([]), rect("t", 0, 0, 1), { x: 0, y: 600 })).toEqual({ x: 0, y: 540 });
    expect(findFreeSpot(docWith([]), rect("t", 0, 0, 1), { x: 2000, y: -100 })).toEqual({ x: 880, y: 0 });
  });

  it("returns the nearest free spot when near is blocked", () => {
    const blocker = rect("b", 440, 270, 1);
    const spot = findFreeSpot(docWith([blocker]), rect("t", 0, 0, 2), { x: 500, y: 300 });
    // The nearest legal spot is directly above or below the blocker (60 away), not beside it (120 away).
    expect(spot).not.toBeNull();
    expect(spot!.x).toBe(440);
    expect(Math.abs(spot!.y - 270)).toBe(60);
  });

  it("returns null when the room is full", () => {
    const doc = docWith([area("full", 0, 0, true, 300, 200)], 300, 200);
    expect(findFreeSpot(doc, round("t", 0, 0, 1), { x: 150, y: 100 })).toBeNull();
  });

  it("lets a wall land on another wall", () => {
    expect(findFreeSpot(docWith([wall("a", 400, 292)]), wall("b", 0, 0), { x: 500, y: 300 })).toEqual({
      x: 400,
      y: 292,
    });
  });
});
