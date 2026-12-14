"use client";

import Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { useCallback, useRef, useState } from "react";
import { Layer, Stage } from "react-konva";
import { zoomAt } from "@/lib/editor/view";
import type { PatternDoc } from "@/lib/pattern/schema";
import { ROOM_HANDLE_ID, ROOM_ID, type CanvasProps, type TapTarget } from "./canvasTypes";
import { DRAG_DISTANCE, ObjectNode } from "./shapes/ObjectNode";
import { RoomHandle } from "./shapes/RoomHandle";
import { RoomShape } from "./shapes/RoomShape";
import { SelectionTransformer } from "./shapes/SelectionTransformer";
import { usePinchZoom, viewOf } from "./usePinchZoom";

// Pinch demo: keep hit-testing (and touchmove events) alive while something is dragged.
Konva.hitOnDragEnabled = true;

const WHEEL_STEP = 1.1;

/** What a tap on `node` means; undefined for UI nodes (Transformer anchors, the room handle). */
function tapTarget(node: Konva.Node, doc: PatternDoc): TapTarget | undefined {
  for (let n: Konva.Node | null = node; n; n = n.getParent()) {
    if (n instanceof Konva.Stage) return null;
    if (n instanceof Konva.Transformer) return undefined;
    const id = n.id();
    if (id === ROOM_ID) return ROOM_ID;
    if (id === ROOM_HANDLE_ID) return undefined;
    if (id && doc.objects.some((o) => o.id === id)) return id;
  }
  return undefined;
}

export function EditorCanvas({ doc, view, size, selectedId, readOnly, onTap, onCommit, onViewChange }: CanvasProps) {
  const stageRef = useRef<Konva.Stage>(null);
  const [invalidId, setInvalidId] = useState<string | null>(null);
  const { gesture, consumeTap, onTouchStart, onTouchMove, onTouchEnd } = usePinchZoom(stageRef, onViewChange);
  const selectedObj = doc.objects.find((o) => o.id === selectedId) ?? null;

  const onInvalidChange = useCallback((id: string, invalid: boolean) => {
    setInvalidId((prev) => (invalid ? id : prev === id ? null : prev));
  }, []);

  function handleTap(e: KonvaEventObject<MouseEvent | TouchEvent | PointerEvent>) {
    if (consumeTap()) return;
    const target = tapTarget(e.target, doc);
    if (target !== undefined) onTap(target);
  }

  function handleDragEnd(e: KonvaEventObject<DragEvent>) {
    const stage = stageRef.current;
    if (stage && e.target === stage) onViewChange(viewOf(stage));
  }

  function handleWheel(e: KonvaEventObject<WheelEvent>) {
    const stage = stageRef.current;
    const pointer = stage?.getPointerPosition();
    if (!stage || !pointer) return;
    e.evt.preventDefault();
    onViewChange(zoomAt(viewOf(stage), pointer, e.evt.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP));
  }

  if (size.width <= 0 || size.height <= 0) return null;

  return (
    <Stage
      ref={stageRef}
      width={size.width}
      height={size.height}
      x={view.x}
      y={view.y}
      scaleX={view.scale}
      scaleY={view.scale}
      draggable
      dragDistance={DRAG_DISTANCE}
      onClick={handleTap}
      onTap={handleTap}
      onDragEnd={handleDragEnd}
      onWheel={handleWheel}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <Layer>
        <RoomShape room={doc.room} selected={selectedId === ROOM_ID} />
      </Layer>
      <Layer>
        {doc.objects.map((obj) => (
          <ObjectNode
            key={obj.id}
            obj={obj}
            doc={doc}
            selected={obj.id === selectedId}
            invalid={obj.id === invalidId}
            draggable={!readOnly && obj.id === selectedId}
            gesture={gesture}
            onCommit={onCommit}
            onInvalidChange={onInvalidChange}
          />
        ))}
      </Layer>
      {!readOnly && (
        <Layer>
          {selectedObj && <SelectionTransformer obj={selectedObj} />}
          {selectedId === ROOM_ID && (
            <RoomHandle room={doc.room} scale={view.scale} gesture={gesture} onCommit={onCommit} />
          )}
        </Layer>
      )}
    </Stage>
  );
}
