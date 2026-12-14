import { Rect } from "react-konva";
import type { Room } from "@/lib/pattern/schema";
import { ROOM_ID } from "../canvasTypes";
import { COLORS, outline } from "./style";

type Props = { room: Room; selected: boolean };

/** The room floor: white with a 2 px dark border; tapping it selects the room (D8). */
export function RoomShape({ room, selected }: Props) {
  const line = outline(selected, false, { stroke: COLORS.ink, strokeWidth: 2 });
  return (
    <Rect
      id={ROOM_ID}
      name={ROOM_ID}
      width={room.w}
      height={room.h}
      fill={COLORS.roomFill}
      {...line}
      strokeScaleEnabled={false}
      perfectDrawEnabled={false}
    />
  );
}
