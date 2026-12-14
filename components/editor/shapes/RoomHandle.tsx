import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { useState, type RefObject } from "react";
import { Rect, Text } from "react-konva";
import { t } from "@/lib/i18n";
import type { Action } from "@/lib/pattern/ops";
import type { Room } from "@/lib/pattern/schema";
import { ROOM_HANDLE_ID } from "../canvasTypes";
import type { GestureState } from "../usePinchZoom";
import { snapBack } from "./ObjectNode";
import { COLORS, FONT } from "./style";

const HANDLE_PX = 36;
const HANDLE_HIT_PX = 12;
const LABEL_PX = 14;

type Props = {
  room: Room;
  scale: number;
  gesture: RefObject<GestureState>;
  onCommit: (action: Action) => boolean;
};

/** D8: the room's bottom-right resize handle (≥ 32 px on screen), with a live size preview. */
export function RoomHandle({ room, scale, gesture, onCommit }: Props) {
  const [preview, setPreview] = useState<Room | null>(null);
  const size = HANDLE_PX / scale;
  const home = { x: room.w - size / 2, y: room.h - size / 2 };

  function sizeAt(node: Konva.Node): Room {
    return { w: Math.round(node.x() + size / 2), h: Math.round(node.y() + size / 2) };
  }

  function onDragEnd(e: KonvaEventObject<DragEvent>) {
    const node = e.target;
    const next = sizeAt(node);
    setPreview(null);
    if (gesture.current.pinching) return snapBack(node, home);
    if (next.w === room.w && next.h === room.h) return node.position(home);
    if (!onCommit({ type: "resizeRoom", ...next })) snapBack(node, home);
  }

  const labelWidth = 160 / scale;
  return (
    <>
      {preview && (
        <>
          <Rect
            width={preview.w}
            height={preview.h}
            stroke={COLORS.selected}
            strokeWidth={2}
            dash={[8, 6]}
            strokeScaleEnabled={false}
            listening={false}
          />
          <Text
            x={preview.w - labelWidth - size}
            y={preview.h - size / 2 - (LABEL_PX + 6) / scale}
            width={labelWidth}
            align="right"
            text={t("editor.roomSize", preview)}
            fontSize={LABEL_PX / scale}
            fontFamily={FONT}
            fontStyle="bold"
            fill={COLORS.selected}
            listening={false}
          />
        </>
      )}
      <Rect
        id={ROOM_HANDLE_ID}
        x={home.x}
        y={home.y}
        width={size}
        height={size}
        cornerRadius={6 / scale}
        fill={COLORS.selected}
        stroke="#ffffff"
        strokeWidth={2}
        strokeScaleEnabled={false}
        hitStrokeWidth={HANDLE_HIT_PX}
        draggable
        dragDistance={2}
        onDragMove={(e) => setPreview(sizeAt(e.target))}
        onDragEnd={onDragEnd}
      />
    </>
  );
}
