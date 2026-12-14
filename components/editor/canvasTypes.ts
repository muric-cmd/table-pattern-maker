import type { Size, View } from "@/lib/editor/view";
import type { Action } from "@/lib/pattern/ops";
import type { PatternDoc } from "@/lib/pattern/schema";

/** The selection id (and Konva node id) of the room floor. Object ids are UUIDs, so they never clash. */
export const ROOM_ID = "room";
export const ROOM_HANDLE_ID = "room-handle";

/** What a tap hit: an object id, ROOM_ID for the floor, or null for the grey area outside the room. */
export type TapTarget = string | null;

export type CanvasProps = {
  doc: PatternDoc;
  view: View;
  size: Size;
  selectedId: string | null;
  readOnly: boolean;
  onTap: (target: TapTarget) => void;
  /** Runs the reducer. Returns false when it rejected the action, so the canvas snaps back. */
  onCommit: (action: Action) => boolean;
  onViewChange: (view: View) => void;
};
