/** Pure view math for the canvas: a world point p is drawn at (p * scale + offset). Not a placement rule. */
export type View = { scale: number; x: number; y: number };
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };

export const MIN_SCALE = 0.25;
export const MAX_SCALE = 4;
export const ZOOM_STEP = 1.25;
export const FIT_PADDING = 24;

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

export function worldToScreen(view: View, p: Point): Point {
  return { x: p.x * view.scale + view.x, y: p.y * view.scale + view.y };
}

export function screenToWorld(view: View, p: Point): Point {
  return { x: (p.x - view.x) / view.scale, y: (p.y - view.y) / view.scale };
}

/** Zooms by `factor` (clamped) while keeping the world point under `point` (screen) fixed. */
export function zoomAt(view: View, point: Point, factor: number): View {
  const scale = clampScale(view.scale * factor);
  const world = screenToWorld(view, point);
  return { scale, x: point.x - world.x * scale, y: point.y - world.y * scale };
}

/** Scales the room to fit the viewport with `padding` on every side (clamped) and centres it. */
export function fitView(room: { w: number; h: number }, viewport: Size, padding = FIT_PADDING): View {
  const scale = clampScale(
    Math.min((viewport.width - 2 * padding) / room.w, (viewport.height - 2 * padding) / room.h),
  );
  return { scale, x: (viewport.width - room.w * scale) / 2, y: (viewport.height - room.h * scale) / 2 };
}

/** The world point at the middle of the viewport. */
export function viewCentre(view: View, viewport: Size): Point {
  return screenToWorld(view, { x: viewport.width / 2, y: viewport.height / 2 });
}

/** Pans (same zoom) so the box's centre is in the middle of the viewport. */
export function centreOn(view: View, box: Box, viewport: Size): View {
  return {
    scale: view.scale,
    x: viewport.width / 2 - (box.x + box.w / 2) * view.scale,
    y: viewport.height / 2 - (box.y + box.h / 2) * view.scale,
  };
}

export function isFullyVisible(view: View, box: Box, viewport: Size): boolean {
  const a = worldToScreen(view, box);
  const b = worldToScreen(view, { x: box.x + box.w, y: box.y + box.h });
  return a.x >= 0 && a.y >= 0 && b.x <= viewport.width && b.y <= viewport.height;
}

export type PinchState = { centre: Point; dist: number };

export function pinchState(a: Point, b: Point): PinchState {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.sqrt(dx * dx + dy * dy) };
}

/** One pinch step: zoom by the finger-distance ratio around the old centre, then pan with the centre. */
export function pinchView(view: View, from: PinchState, to: PinchState): View {
  const zoomed = from.dist > 0 ? zoomAt(view, from.centre, to.dist / from.dist) : view;
  return { ...zoomed, x: zoomed.x + to.centre.x - from.centre.x, y: zoomed.y + to.centre.y - from.centre.y };
}
