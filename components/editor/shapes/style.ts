/** Shared canvas colours and the outline an object gets for its state (selected / illegal drop, D3). */
export const COLORS = {
  ink: "#1f2937",
  muted: "#4b5563",
  tableFill: "#fef3c7",
  wall: "#111827",
  areaFill: "#e5e7eb",
  roomFill: "#ffffff",
  selected: "#2563eb",
  invalid: "#dc2626",
  tagFill: "#ffffff",
} as const;

export const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export type Outline = { stroke: string; strokeWidth: number };

export function outline(selected: boolean, invalid: boolean, base: Outline): Outline {
  if (invalid) return { stroke: COLORS.invalid, strokeWidth: 4 };
  if (selected) return { stroke: COLORS.selected, strokeWidth: 3 };
  return base;
}
