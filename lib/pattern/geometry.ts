import type { ObjectKind, PatternDoc, Room } from "./schema";

/** The geometric part of any object. */
export type Shape = { kind: ObjectKind; x: number; y: number; w: number; h: number };
export type Point = { x: number; y: number };

const EPS = 0.001;
const SPIRAL_STEP = 10;

type Circle = { cx: number; cy: number; r: number };

function toCircle(s: Shape): Circle {
  return { cx: s.x + s.w / 2, cy: s.y + s.h / 2, r: s.w / 2 };
}

function rectsOverlap(a: Shape, b: Shape): boolean {
  return a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
}

function circleRectOverlap(c: Circle, r: Shape): boolean {
  const nx = Math.min(Math.max(c.cx, r.x), r.x + r.w);
  const ny = Math.min(Math.max(c.cy, r.y), r.y + r.h);
  return Math.hypot(c.cx - nx, c.cy - ny) < c.r - EPS;
}

/** True when the shapes share interior area. Touching edges is not an overlap. */
export function overlaps(a: Shape, b: Shape): boolean {
  if (!rectsOverlap(a, b)) return false;
  const aRound = a.kind === "round";
  const bRound = b.kind === "round";
  if (aRound && bRound) {
    const ca = toCircle(a);
    const cb = toCircle(b);
    return Math.hypot(ca.cx - cb.cx, ca.cy - cb.cy) < ca.r + cb.r - EPS;
  }
  if (aRound) return circleRectOverlap(toCircle(a), b);
  if (bRound) return circleRectOverlap(toCircle(b), a);
  return true;
}

export function insideRoom(obj: Shape, room: Room): boolean {
  return obj.x >= -EPS && obj.y >= -EPS && obj.x + obj.w <= room.w + EPS && obj.y + obj.h <= room.h + EPS;
}

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(value, max));
}

export function clampToRoom<T extends Shape>(obj: T, room: Room): T {
  return { ...obj, x: clamp(obj.x, room.w - obj.w), y: clamp(obj.y, room.h - obj.h) };
}

/** Inside the room and overlapping nothing except (wall on wall). */
export function canPlace(doc: PatternDoc, obj: Shape, ignoreId?: string): boolean {
  if (!insideRoom(obj, doc.room)) return false;
  return doc.objects.every(
    (other) =>
      other.id === ignoreId || (other.kind === "wall" && obj.kind === "wall") || !overlaps(other, obj),
  );
}

/** Offsets of one square ring of the spiral, nearest (Euclidean) first. */
function ring(k: number): Point[] {
  if (k === 0) return [{ x: 0, y: 0 }];
  const points: Point[] = [];
  for (let i = -k; i <= k; i++) {
    points.push({ x: i, y: -k }, { x: i, y: k });
    if (i !== -k && i !== k) points.push({ x: -k, y: i }, { x: k, y: i });
  }
  return points.sort((a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y));
}

/** Top-left of the free spot closest to `near` (the object's centre), or null when the room is full. */
export function findFreeSpot(doc: PatternDoc, obj: Shape, near: Point): Point | null {
  const start = clampToRoom(
    { ...obj, x: Math.round(near.x - obj.w / 2), y: Math.round(near.y - obj.h / 2) },
    doc.room,
  );
  const maxRing = Math.ceil(Math.max(doc.room.w, doc.room.h) / SPIRAL_STEP);
  for (let k = 0; k <= maxRing; k++) {
    for (const offset of ring(k)) {
      const candidate = { ...start, x: start.x + offset.x * SPIRAL_STEP, y: start.y + offset.y * SPIRAL_STEP };
      if (canPlace(doc, candidate)) return { x: candidate.x, y: candidate.y };
    }
  }
  return null;
}
