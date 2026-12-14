"use client";

import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useState } from "react";
import { Editor } from "@/components/editor/Editor";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { t } from "@/lib/i18n";
import { createObject, editorReducer } from "@/lib/pattern/ops";
import { emptyDoc, type PatternDoc } from "@/lib/pattern/schema";

declare global {
  interface Window {
    __konva?: unknown;
  }
}

const DEBUG_TABLES = 100;
const DEBUG_ROOM = { w: 2000, h: 1200 };
const DEBUG_PITCH = 95;
const DEBUG_COLUMNS = 20;

/** Debug fill for the NFR-05 check: grows the room if needed, then adds round tables on a grid (009 removes it). */
function addDebugTables(doc: PatternDoc): PatternDoc {
  let next = editorReducer(doc, {
    type: "resizeRoom",
    w: Math.max(doc.room.w, DEBUG_ROOM.w),
    h: Math.max(doc.room.h, DEBUG_ROOM.h),
  });
  for (let i = 0; i < DEBUG_TABLES; i++) {
    const near = { x: 60 + (i % DEBUG_COLUMNS) * DEBUG_PITCH, y: 60 + Math.floor(i / DEBUG_COLUMNS) * DEBUG_PITCH };
    const obj = createObject("round", near, next);
    if (!obj) break;
    next = editorReducer(next, { type: "add", obj });
  }
  return next;
}

export function DevEditorPlayground() {
  const [doc, setDoc] = useState<PatternDoc>(emptyDoc);
  const [readOnly, setReadOnly] = useState(false);
  const [tapped, setTapped] = useState("");

  // D12: the E2E specs find Konva nodes through the namespace (dev page only).
  useEffect(() => {
    void import("konva").then((m) => {
      window.__konva = m.default;
    });
  }, []);

  return (
    <div className="flex h-dvh flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b px-3 py-1">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Switch checked={readOnly} onCheckedChange={setReadOnly} />
          {t("dev.readOnly")}
        </label>
        <Button type="button" variant="outline" className="h-11 gap-2" onClick={() => setDoc(addDebugTables)}>
          <HugeiconsIcon icon={Add01Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("dev.add100")}
        </Button>
        <p data-testid="tapped-table" className="sr-only">
          {tapped}
        </p>
        <pre data-testid="doc-json" hidden>
          {JSON.stringify(doc)}
        </pre>
      </div>
      <div className="min-h-0 flex-1">
        <Editor doc={doc} onChange={setDoc} readOnly={readOnly} onTableTap={setTapped} />
      </div>
    </div>
  );
}
