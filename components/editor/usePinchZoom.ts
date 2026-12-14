import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { useCallback, useRef, type RefObject } from "react";
import { pinchState, pinchView, type PinchState, type Point, type View } from "@/lib/editor/view";

export type GestureState = {
  /** True while two fingers are down: object drags and transforms are cancelled (snap back, no commit). */
  pinching: boolean;
  /** The lift that ends a pinch must not count as a tap. */
  suppressTap: boolean;
};

export function viewOf(stage: Konva.Stage): View {
  return { scale: stage.scaleX(), x: stage.x(), y: stage.y() };
}

function toStagePoint(touch: Touch, rect: DOMRect): Point {
  return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
}

function cancelDrags(stage: Konva.Stage) {
  if (stage.isDragging()) stage.stopDrag();
  stage.find((node: Konva.Node) => node.isDragging()).forEach((node) => node.stopDrag());
  stage.find<Konva.Transformer>("Transformer").forEach((tr) => tr.stopTransform());
}

/**
 * Two-finger pinch zoom around the pinch centre (Konva "Multi-touch scale" demo). The stage
 * transform is applied imperatively during the gesture and handed to React once it ends (NFR-05).
 */
export function usePinchZoom(stageRef: RefObject<Konva.Stage | null>, onViewChange: (view: View) => void) {
  const gesture = useRef<GestureState>({ pinching: false, suppressTap: false });
  const last = useRef<PinchState | null>(null);

  const onTouchStart = useCallback((e: KonvaEventObject<TouchEvent>) => {
    if (e.evt.touches.length === 1) gesture.current.suppressTap = false;
  }, []);

  const onTouchMove = useCallback(
    (e: KonvaEventObject<TouchEvent>) => {
      const stage = stageRef.current;
      const touches = e.evt.touches;
      if (!stage || touches.length < 2) return;
      e.evt.preventDefault();
      if (!gesture.current.pinching) {
        gesture.current.pinching = true;
        cancelDrags(stage);
      }
      const rect = stage.container().getBoundingClientRect();
      const next = pinchState(toStagePoint(touches[0], rect), toStagePoint(touches[1], rect));
      if (last.current) {
        const view = pinchView(viewOf(stage), last.current, next);
        stage.scale({ x: view.scale, y: view.scale });
        stage.position({ x: view.x, y: view.y });
        stage.batchDraw();
      }
      last.current = next;
    },
    [stageRef],
  );

  const onTouchEnd = useCallback(
    (e: KonvaEventObject<TouchEvent>) => {
      const stage = stageRef.current;
      if (e.evt.touches.length >= 2) return;
      last.current = null;
      if (!stage || !gesture.current.pinching) return;
      gesture.current.pinching = false;
      gesture.current.suppressTap = true;
      onViewChange(viewOf(stage));
    },
    [stageRef, onViewChange],
  );

  /** True (once) when this tap is the lift that ended a pinch, so the caller ignores it. */
  const consumeTap = useCallback(() => {
    const suppressed = gesture.current.suppressTap;
    gesture.current.suppressTap = false;
    return suppressed;
  }, []);

  return { gesture, consumeTap, onTouchStart, onTouchMove, onTouchEnd };
}
