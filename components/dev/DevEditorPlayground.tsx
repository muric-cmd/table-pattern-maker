"use client";

import { useState } from "react";
import { DevTestHooks } from "@/components/dev/DevTestHooks";
import { Editor } from "@/components/editor/Editor";
import { ExportButton } from "@/components/export/ExportButton";
import { Switch } from "@/components/ui/switch";
import { t } from "@/lib/i18n";
import { emptyDoc, type PatternDoc } from "@/lib/pattern/schema";

/** The title the export uses on this page (dev only, so not a UI string). */
const DEV_TITLE = "Dev venue";

export function DevEditorPlayground() {
  const [doc, setDoc] = useState<PatternDoc>(emptyDoc);
  const [readOnly, setReadOnly] = useState(false);
  const [tapped, setTapped] = useState("");
  const [exportNotes, setExportNotes] = useState(true);

  return (
    <div className="flex h-dvh flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 py-1">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Switch checked={readOnly} onCheckedChange={setReadOnly} />
          {t("dev.readOnly")}
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Switch checked={exportNotes} onCheckedChange={setExportNotes} />
          {t("dev.exportNotes")}
        </label>
        <ExportButton doc={doc} title={DEV_TITLE} includeNotes={exportNotes} />
        <p data-testid="tapped-table" className="sr-only">
          {tapped}
        </p>
        <DevTestHooks doc={doc} />
      </div>
      <div className="min-h-0 flex-1">
        <Editor doc={doc} onChange={setDoc} readOnly={readOnly} onTableTap={setTapped} />
      </div>
    </div>
  );
}
