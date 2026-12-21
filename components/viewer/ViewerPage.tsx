"use client";

import { useState } from "react";
import { DevTestHooks } from "@/components/dev/DevTestHooks";
import { Editor } from "@/components/editor/Editor";
import { ExportButton } from "@/components/export/ExportButton";
import { isTable, type PatternDoc } from "@/lib/pattern/schema";
import { TableGuestsSheet } from "./TableGuestsSheet";

type Props = { title: string; doc: PatternDoc; showNotes: boolean };

// The viewer never changes the doc; a stable no-op keeps the read-only Editor's pan, pinch and +/−/Fit.
const noop = () => {};

/**
 * FR-18: the public, read-only venue. `doc` comes from `get_shared_pattern`, which already removed notes
 * when they aren't allowed; `includeNotes` only controls export formatting (FR-21). No refetch (D8).
 */
export function ViewerPage({ title, doc, showNotes }: Props) {
  const [tableId, setTableId] = useState<string | null>(null);
  const table = doc.objects.find((obj) => obj.id === tableId);

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-2 border-b px-3 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1">
        <h1 title={title} className="min-w-0 flex-1 truncate text-lg font-semibold">
          {title}
        </h1>
        <ExportButton doc={doc} title={title} includeNotes={showNotes} />
      </header>
      <main className="min-h-0 flex-1">
        <Editor doc={doc} onChange={noop} readOnly onTableTap={setTableId} />
      </main>
      <TableGuestsSheet table={table && isTable(table) ? table : null} onClose={() => setTableId(null)} />
      <DevTestHooks doc={doc} />
    </div>
  );
}
