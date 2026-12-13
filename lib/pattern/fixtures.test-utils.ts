import type { Area, PatternDoc, PatternObject, RectTable, RoundTable, Wall } from "./schema";

export function round(id: string, x: number, y: number, number: number, size = 80): RoundTable {
  return { id, kind: "round", x, y, w: size, h: size, number, guests: [] };
}

export function rect(id: string, x: number, y: number, number: number): RectTable {
  return { id, kind: "rect", x, y, w: 120, h: 60, number, guests: [] };
}

export function wall(id: string, x: number, y: number, w = 200, h = 16): Wall {
  return { id, kind: "wall", x, y, w, h };
}

export function area(
  id: string,
  x: number,
  y: number,
  noSpace = false,
  w = 160,
  h = 100,
): Area {
  return { id, kind: "area", x, y, w, h, label: "Area", noSpace };
}

export function docWith(objects: PatternObject[], w = 1000, h = 600): PatternDoc {
  return { version: 1, room: { w, h }, objects };
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
