import type Konva from "konva";
import type { Box as KonvaBox } from "konva/lib/shapes/Transformer";
import { useCallback, useEffect, useRef } from "react";
import { Transformer } from "react-konva";
import { MIN, type ObjectKind, type PatternObject } from "@/lib/pattern/schema";
import { COLORS } from "./style";

const ALL_ANCHORS = [
  "top-left",
  "top-center",
  "top-right",
  "middle-right",
  "bottom-right",
  "bottom-center",
  "bottom-left",
  "middle-left",
];
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"];
const ANCHOR_PX = 20;
/** Extra invisible hit stroke, so the touch area is ANCHOR_PX + this ≥ 36 px. */
const ANCHOR_HIT_PX = 18;
/**
 * Pushes the anchors out from the object, so their hit areas reach only ~6 px inside it: the centre of a
 * small table (≈ 29 px on a portrait phone) stays free for the second tap (D1) and for dragging.
 */
const PADDING_PX = 12;

/** D7: round = 4 corners (ratio kept), rect/area = 8, wall = the 2 on its long axis. */
function anchorsFor(obj: PatternObject): string[] {
  if (obj.kind === "round") return CORNERS;
  if (obj.kind === "wall") return obj.w >= obj.h ? ["middle-left", "middle-right"] : ["top-center", "bottom-center"];
  return ALL_ANCHORS;
}

/** 001's minimum sizes (MIN); the wall keeps its thickness because only its long-axis anchors exist. */
function meetsMinimum(kind: ObjectKind, w: number, h: number): boolean {
  if (kind === "wall") return Math.max(w, h) >= MIN.wallLength;
  const min = kind === "area" ? MIN.area : MIN.table;
  return w >= min && h >= min;
}

function styleAnchor(anchor: Konva.Rect) {
  anchor.hitStrokeWidth(ANCHOR_HIT_PX);
}

export function SelectionTransformer({ obj }: { obj: PatternObject }) {
  const ref = useRef<Konva.Transformer>(null);

  useEffect(() => {
    const tr = ref.current;
    const node = tr?.getStage()?.findOne(`#${obj.id}`);
    if (!tr) return;
    tr.nodes(node ? [node] : []);
    tr.forceUpdate();
    tr.getLayer()?.batchDraw();
  }, [obj]);

  const boundBox = useCallback(
    (oldBox: KonvaBox, newBox: KonvaBox): KonvaBox => {
      const scale = ref.current?.getStage()?.scaleX() ?? 1;
      const w = newBox.width / scale;
      const h = newBox.height / scale;
      return newBox.width > 0 && newBox.height > 0 && meetsMinimum(obj.kind, w, h) ? newBox : oldBox;
    },
    [obj.kind],
  );

  return (
    <Transformer
      ref={ref}
      rotateEnabled={false}
      flipEnabled={false}
      ignoreStroke
      keepRatio={obj.kind === "round"}
      enabledAnchors={anchorsFor(obj)}
      padding={PADDING_PX}
      anchorSize={ANCHOR_PX}
      anchorCornerRadius={4}
      anchorStroke={COLORS.selected}
      anchorStyleFunc={styleAnchor}
      borderStroke={COLORS.selected}
      boundBoxFunc={boundBox}
    />
  );
}
