"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  ZOOM_STEP,
  centreOn,
  fitView,
  isFullyVisible,
  viewCentre,
  zoomAt,
  type Size,
  type View,
} from "@/lib/editor/view";
import { t } from "@/lib/i18n";
import { createObject } from "@/lib/pattern/ops";
import { isTable, type ObjectKind, type PatternDoc, type PatternObject } from "@/lib/pattern/schema";
import { ROOM_ID, type TapTarget } from "./canvasTypes";
import { useCommit } from "./useCommit";
import { useStageSize } from "./useStageSize";
import { ZoomControls } from "./ZoomControls";

// Konva touches `window` on import, so the canvas is client-only and code-split.
const EditorCanvas = dynamic(() => import("./EditorCanvas").then((m) => m.EditorCanvas), { ssr: false });

// 007 D10: edit-only parts are split out, so the read-only viewer never loads them. SSR stays on for the creator.
// Each one renders as soon as the editor mounts in edit mode: a part first rendered later (on a tap) would
// suspend up to the page's Suspense boundary. That is why the toolbar and selection bar share EditorBar.
const EditorBar = dynamic(() => import("./EditorBar").then((m) => m.EditorBar));
const TableSheet = dynamic(() => import("./TableSheet").then((m) => m.TableSheet));
const AreaDialog = dynamic(() => import("./AreaDialog").then((m) => m.AreaDialog));
const DeleteObjectDialog = dynamic(() => import("./DeleteObjectDialog").then((m) => m.DeleteObjectDialog));
const RotateHint = dynamic(() => import("./RotateHint").then((m) => m.RotateHint));

export type EditorProps = {
  doc: PatternDoc;
  /** Called only on commits (drop, resize end, button press, dialog save), never mid-gesture. */
  onChange: (doc: PatternDoc) => void;
  readOnly?: boolean;
  /** Second tap on a selected table (edit mode) or any tap on a table (readOnly). */
  onTableTap?: (tableId: string) => void;
};

type Orientation = "portrait" | "landscape";

const INITIAL_VIEW: View = { scale: 1, x: 0, y: 0 };

function orientationOf(size: Size): Orientation | null {
  if (size.width <= 0 || size.height <= 0) return null;
  return size.width >= size.height ? "landscape" : "portrait";
}

function hasArea(size: Size): boolean {
  return size.width > 0 && size.height > 0;
}

export function Editor({ doc, onChange, readOnly = false, onTableTap }: EditorProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const size = useStageSize(canvasRef);
  const [view, setView] = useState<View>(INITIAL_VIEW);
  const [fittedFor, setFittedFor] = useState<Orientation | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<PatternObject | null>(null);
  const [editingArea, setEditingArea] = useState(false);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const { commit, commitMany } = useCommit(doc, onChange);

  // D9: auto-fit on the first measured size and on an orientation change only.
  const orientation = orientationOf(size);
  if (orientation && orientation !== fittedFor) {
    setFittedFor(orientation);
    setView(fitView(doc.room, size));
  }

  const selectedObj = doc.objects.find((o) => o.id === selectedId) ?? null;
  const selectionGone = selectedId !== null && selectedId !== ROOM_ID && selectedObj === null;
  if (selectionGone || (readOnly && selectedId !== null)) setSelectedId(null);

  function findTable(id: TapTarget) {
    const obj = doc.objects.find((o) => o.id === id);
    return obj && isTable(obj) ? obj : undefined;
  }

  // The sheet reads its table from `doc` on every render; it closes (unsaved) once the table is gone.
  const sheetTable = sheetId === null || readOnly ? null : (findTable(sheetId) ?? null);
  if (sheetId !== null && sheetTable === null) setSheetId(null);

  function handleTap(target: TapTarget) {
    const table = findTable(target);
    if (readOnly) {
      if (table) onTableTap?.(table.id);
      return;
    }
    if (table && table.id === selectedId) {
      setSheetId(table.id);
      onTableTap?.(table.id);
      return;
    }
    setSelectedId(target);
  }

  function add(kind: ObjectKind) {
    const near = hasArea(size) ? viewCentre(view, size) : { x: doc.room.w / 2, y: doc.room.h / 2 };
    const obj = createObject(kind, near, doc);
    if (!obj) {
      toast.error(t("editor.noFreeSpace"));
      return;
    }
    if (!commit({ type: "add", obj }, "editor.noFreeSpace")) return;
    setSelectedId(obj.id);
    if (hasArea(size) && !isFullyVisible(view, obj, size)) setView(centreOn(view, obj, size));
  }

  function zoomBy(factor: number) {
    setView(zoomAt(view, { x: size.width / 2, y: size.height / 2 }, factor));
  }

  function confirmDelete(obj: PatternObject) {
    commit({ type: "delete", id: obj.id });
    setDeleting(null);
    setSelectedId(null);
  }

  const selectedKind = selectedId === ROOM_ID ? "room" : selectedObj?.kind;

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col [@media(orientation:landscape)_and_(max-height:500px)]:flex-row">
      <div ref={canvasRef} className="relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden bg-neutral-200 select-none">
        <div className="absolute inset-0">
          <EditorCanvas
            doc={doc}
            view={view}
            size={size}
            selectedId={readOnly ? null : selectedId}
            readOnly={readOnly}
            onTap={handleTap}
            onCommit={(action) => commit(action)}
            onViewChange={setView}
          />
        </div>
        {!readOnly && <RotateHint />}
        <ZoomControls
          onZoomIn={() => zoomBy(ZOOM_STEP)}
          onZoomOut={() => zoomBy(1 / ZOOM_STEP)}
          onFit={() => hasArea(size) && setView(fitView(doc.room, size))}
        />
      </div>
      {!readOnly && (
        <EditorBar
          selectedKind={selectedKind}
          onAdd={add}
          onEdit={() => setEditingArea(true)}
          onRotate={() => selectedObj && commit({ type: "rotate90", id: selectedObj.id })}
          onDelete={() => setDeleting(selectedObj)}
          onDone={() => setSelectedId(null)}
        />
      )}
      {!readOnly && (
        <>
          <DeleteObjectDialog obj={deleting} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
          <AreaDialog
            area={selectedObj?.kind === "area" ? selectedObj : null}
            open={editingArea}
            onOpenChange={setEditingArea}
            onSave={(action) => commit(action)}
          />
          <TableSheet
            doc={doc}
            table={sheetTable}
            open={sheetTable !== null}
            onClose={() => setSheetId(null)}
            commit={commit}
            commitMany={commitMany}
          />
        </>
      )}
    </div>
  );
}
