const TILE = 12;
let cached: HTMLCanvasElement | null = null;

/** A seamless 45° hatch tile for NO SPACE areas, drawn once on an offscreen canvas and cached. */
export function hatchPattern(): HTMLImageElement {
  if (!cached) {
    cached = document.createElement("canvas");
    cached.width = TILE;
    cached.height = TILE;
    const ctx = cached.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#e5e7eb";
      ctx.fillRect(0, 0, TILE, TILE);
      ctx.strokeStyle = "#6b7280";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, TILE);
      ctx.lineTo(TILE, 0);
      ctx.moveTo(-1, 1);
      ctx.lineTo(1, -1);
      ctx.moveTo(TILE - 1, TILE + 1);
      ctx.lineTo(TILE + 1, TILE - 1);
      ctx.stroke();
    }
  }
  // Konva draws a canvas pattern fine (its getter is typed HTMLImageElement | HTMLCanvasElement),
  // but the config type only names HTMLImageElement.
  return cached as unknown as HTMLImageElement;
}
