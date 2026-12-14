import { Rect } from "react-konva";
import type { Wall } from "@/lib/pattern/schema";
import { COLORS, outline } from "./style";

type Props = { wall: Wall; selected: boolean; invalid: boolean };

export function WallShape({ wall, selected, invalid }: Props) {
  const line = outline(selected, invalid, { stroke: COLORS.wall, strokeWidth: 0 });
  return (
    <Rect
      width={wall.w}
      height={wall.h}
      fill={COLORS.wall}
      {...line}
      strokeScaleEnabled={false}
      perfectDrawEnabled={false}
    />
  );
}
