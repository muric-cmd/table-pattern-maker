import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { Vector2d } from "konva/lib/types";
import { memo, useCallback, type RefObject } from "react";
import { Group } from "react-konva";
import { screenToWorld, worldToScreen } from "@/lib/editor/view";
import { canPlace, clampToRoom } from "@/lib/pattern/geometry";
import type { Action } from "@/lib/pattern/ops";
import type { PatternDoc, PatternObject } from "@/lib/pattern/schema";
import type { GestureState } from "../usePinchZoom";
import { viewOf } from "../usePinchZoom";
import { AreaShape } from "./AreaShape";
import { TableShape } from "./TableShape";
import { WallShape } from "./WallShape";

export const DRAG_DISTANCE = 6;
const SNAP_BACK_SECONDS = 0.2;

type Box = { x: number; y: number; w: number; h: number };

type Props = {
  obj: PatternObject;
  doc: PatternDoc;
  selected: boolean;
  invalid: boolean;
  draggable: boolean;
  gesture: RefObject<GestureState>;
  onCommit: (action: Action) => boolean;
  onInvalidChange: (id: string, invalid: boolean) => void;
};

/** Tweens a node back to its doc position at scale 1 (FR-11 "visibly snaps back"). */
export function snapBack(node: Konva.Node, to: { x: number; y: number }) {
  node.to({ x: to.x, y: to.y, scaleX: 1, scaleY: 1, duration: SNAP_BACK_SECONDS });
}

/** The node's box in world units; a transform only changes x/y/scale, never the children. */
function boxOf(node: Konva.Node, obj: PatternObject): Box {
  return { x: node.x(), y: node.y(), w: obj.w * node.scaleX(), h: obj.h * node.scaleY() };
}

function rounded(box: Box): Box {
  return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) };
}

function sameBox(a: Box, b: Box): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

function ObjectNodeImpl({ obj, doc, selected, invalid, draggable, gesture, onCommit, onInvalidChange }: Props) {
  const liveCheck = useCallback(
    (node: Konva.Node) => {
      const box = rounded(boxOf(node, obj));
      onInvalidChange(obj.id, !canPlace(doc, { kind: obj.kind, ...box }, obj.id));
    },
    [doc, obj, onInvalidChange],
  );

  // Keeps the object inside the room (001's clampToRoom), in world units via the stage transform.
  const dragBound = useCallback(
    function (this: Konva.Node, pos: Vector2d): Vector2d {
      const stage = this.getStage();
      if (!stage) return pos;
      const view = viewOf(stage);
      const world = screenToWorld(view, pos);
      const clamped = clampToRoom({ kind: obj.kind, x: world.x, y: world.y, w: obj.w, h: obj.h }, doc.room);
      return worldToScreen(view, clamped);
    },
    [doc.room, obj],
  );

  const onDragEnd = useCallback(
    (e: KonvaEventObject<DragEvent>) => {
      const node = e.target;
      const box = rounded(boxOf(node, obj));
      onInvalidChange(obj.id, false);
      if (gesture.current.pinching) return snapBack(node, obj);
      if (box.x === obj.x && box.y === obj.y) return node.position({ x: obj.x, y: obj.y });
      if (!onCommit({ type: "move", id: obj.id, x: box.x, y: box.y })) snapBack(node, obj);
    },
    [gesture, obj, onCommit, onInvalidChange],
  );

  const onTransformEnd = useCallback(
    (e: KonvaEventObject<Event>) => {
      const node = e.target;
      const box = rounded(boxOf(node, obj));
      onInvalidChange(obj.id, false);
      if (gesture.current.pinching) return snapBack(node, obj);
      const scale = node.scale();
      // The children are drawn from the doc size, so the scale goes back to 1 before the new size arrives.
      node.scale({ x: 1, y: 1 });
      if (sameBox(box, obj)) return node.position({ x: obj.x, y: obj.y });
      if (onCommit({ type: "resize", id: obj.id, ...box })) return;
      node.scale(scale);
      snapBack(node, obj);
    },
    [gesture, obj, onCommit, onInvalidChange],
  );

  return (
    <Group
      id={obj.id}
      name={obj.kind}
      x={obj.x}
      y={obj.y}
      draggable={draggable}
      dragDistance={DRAG_DISTANCE}
      dragBoundFunc={draggable ? dragBound : undefined}
      onDragMove={(e) => liveCheck(e.target)}
      onDragEnd={onDragEnd}
      onTransform={(e) => liveCheck(e.target)}
      onTransformEnd={onTransformEnd}
    >
      {obj.kind === "wall" ? (
        <WallShape wall={obj} selected={selected} invalid={invalid} />
      ) : obj.kind === "area" ? (
        <AreaShape area={obj} selected={selected} invalid={invalid} />
      ) : (
        <TableShape table={obj} selected={selected} invalid={invalid} />
      )}
    </Group>
  );
}

export const ObjectNode = memo(ObjectNodeImpl);
