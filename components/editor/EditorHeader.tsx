"use client";

import { RenameDialog } from "@/components/dashboard/RenameDialog";
import { ExportButton } from "@/components/export/ExportButton";
import { ShareButton } from "@/components/share/ShareButton";
import type { AutosaveStatus } from "@/lib/hooks/useAutosave";
import type { PatternDoc } from "@/lib/pattern/schema";
import type { ShareState } from "@/lib/pattern/share";
import { BackButton } from "./BackButton";
import { SaveIndicator } from "./SaveIndicator";

type Props = {
  id: string;
  title: string;
  doc: PatternDoc;
  status: AutosaveStatus;
  retry: () => void;
  flush: () => Promise<boolean>;
  onRenamed: (title: string) => void;
  share: ShareState;
  onShareChange: (state: ShareState) => void;
};

/**
 * 006 D7 + 007 D5: below `sm`, two rows ([Back][Title ✎] / [status ……][Export][Share]); from `sm` up, one row
 * ([Back][Title ✎ ……][status][Export][Share]). The title takes the free space and truncates; the status
 * truncates before Export, Share or Retry lose their labels.
 */
export function EditorHeader({ id, title, doc, status, retry, flush, onRenamed, share, onShareChange }: Props) {
  return (
    <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-1.5 gap-y-1 sm:gap-x-2 border-b px-2 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto]">
      <BackButton saved={status === "saved"} flush={flush} />
      <h1 className="col-span-3 flex min-w-0 sm:col-span-1">
        <RenameDialog id={id} title={title} onRenamed={onRenamed} variant="header" />
      </h1>
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <SaveIndicator status={status} onRetry={retry} />
      </div>
      <ExportButton doc={doc} title={title} includeNotes />
      <ShareButton id={id} title={title} share={share} onShareChange={onShareChange} status={status} flush={flush} />
    </header>
  );
}
