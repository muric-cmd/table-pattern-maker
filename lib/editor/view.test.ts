import { describe, expect, it } from "vitest";
import {
  MAX_SCALE,
  MIN_SCALE,
  centreOn,
  clampScale,
  fitView,
  isFullyVisible,
  pinchView,
  screenToWorld,
  viewCentre,
  worldToScreen,
  zoomAt,
  type View,
} from "./view";

const ROOM = { w: 1000, h: 600 };

describe("clampScale", () => {
  it("caps at 0.25 and 4", () => {
    expect(clampScale(0.1)).toBe(MIN_SCALE);
    expect(clampScale(10)).toBe(MAX_SCALE);
    expect(clampScale(1.5)).toBe(1.5);
    expect(MIN_SCALE).toBe(0.25);
    expect(MAX_SCALE).toBe(4);
  });
});

describe("screenToWorld / worldToScreen", () => {
  it("round-trips a point", () => {
    const view: View = { scale: 1.7, x: -123, y: 45 };
    const p = { x: 321.5, y: -77 };
    const back = screenToWorld(view, worldToScreen(view, p));
    expect(back.x).toBeCloseTo(p.x);
    expect(back.y).toBeCloseTo(p.y);
  });

  it("applies scale then offset", () => {
    expect(worldToScreen({ scale: 2, x: 10, y: 20 }, { x: 5, y: 5 })).toEqual({ x: 20, y: 30 });
  });
});

describe("zoomAt", () => {
  it("keeps the world point under the pointer fixed", () => {
    const view: View = { scale: 1, x: 30, y: 40 };
    const pointer = { x: 200, y: 150 };
    const before = screenToWorld(view, pointer);
    const next = zoomAt(view, pointer, 1.25);
    expect(next.scale).toBeCloseTo(1.25);
    const after = screenToWorld(next, pointer);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("clamps the scale and still keeps the point fixed", () => {
    const view: View = { scale: 3.5, x: 0, y: 0 };
    const pointer = { x: 100, y: 100 };
    const next = zoomAt(view, pointer, 2);
    expect(next.scale).toBe(MAX_SCALE);
    expect(screenToWorld(next, pointer).x).toBeCloseTo(screenToWorld(view, pointer).x);
  });
});

describe("fitView", () => {
  it("fits a 1000×600 room into a 390×600 portrait viewport with 24 px padding, centred", () => {
    const view = fitView(ROOM, { width: 390, height: 600 });
    expect(view.scale).toBeCloseTo((390 - 48) / 1000);
    expect(view.x).toBeCloseTo(24);
    const roomScreenH = 600 * view.scale;
    expect(view.y).toBeCloseTo((600 - roomScreenH) / 2);
  });

  it("fits a 1000×600 room into a 915×300 landscape viewport, centred", () => {
    const view = fitView(ROOM, { width: 915, height: 300 });
    expect(view.scale).toBeCloseTo((300 - 48) / 600);
    expect(view.y).toBeCloseTo(24);
    expect(view.x).toBeCloseTo((915 - 1000 * view.scale) / 2);
  });

  it("clamps at 0.25 for a 4000×4000 room in a small viewport and still centres it", () => {
    const view = fitView({ w: 4000, h: 4000 }, { width: 390, height: 600 });
    expect(view.scale).toBe(MIN_SCALE);
    expect(view.x).toBeCloseTo((390 - 1000) / 2);
    expect(view.y).toBeCloseTo((600 - 1000) / 2);
  });
});

describe("isFullyVisible / centreOn", () => {
  const viewport = { width: 400, height: 300 };
  const view: View = { scale: 1, x: 0, y: 0 };

  it("is true for a box inside the view and false for one outside or cut off", () => {
    expect(isFullyVisible(view, { x: 10, y: 10, w: 100, h: 50 }, viewport)).toBe(true);
    expect(isFullyVisible(view, { x: 350, y: 10, w: 100, h: 50 }, viewport)).toBe(false);
    expect(isFullyVisible(view, { x: 900, y: 900, w: 10, h: 10 }, viewport)).toBe(false);
  });

  it("centres a box without changing the zoom", () => {
    const zoomed: View = { scale: 2, x: 0, y: 0 };
    const box = { x: 900, y: 700, w: 100, h: 50 };
    const next = centreOn(zoomed, box, viewport);
    expect(next.scale).toBe(2);
    const centre = worldToScreen(next, { x: 950, y: 725 });
    expect(centre.x).toBeCloseTo(200);
    expect(centre.y).toBeCloseTo(150);
    expect(isFullyVisible(next, box, viewport)).toBe(true);
  });

  it("viewCentre returns the world point at the middle of the viewport", () => {
    const centre = viewCentre({ scale: 2, x: -100, y: 50 }, viewport);
    expect(centre).toEqual({ x: 150, y: 50 });
  });
});

describe("pinchView", () => {
  it("zooms by the finger distance ratio around the pinch centre and follows the centre", () => {
    const view: View = { scale: 1, x: 0, y: 0 };
    const from = { centre: { x: 100, y: 100 }, dist: 100 };
    const to = { centre: { x: 110, y: 90 }, dist: 150 };
    const next = pinchView(view, from, to);
    expect(next.scale).toBeCloseTo(1.5);
    const world = screenToWorld(view, from.centre);
    const now = worldToScreen(next, world);
    expect(now.x).toBeCloseTo(110);
    expect(now.y).toBeCloseTo(90);
  });

  it("clamps the scale", () => {
    const next = pinchView({ scale: 0.3, x: 0, y: 0 }, { centre: { x: 0, y: 0 }, dist: 200 }, { centre: { x: 0, y: 0 }, dist: 20 });
    expect(next.scale).toBe(MIN_SCALE);
  });
});
