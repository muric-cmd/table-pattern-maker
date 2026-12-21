"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { saveDoc } from "@/app/patterns/[id]/actions";
import { DevTestHooks } from "@/components/dev/DevTestHooks";
import { t, type MessageKey } from "@/lib/i18n";
import { useAutosave, type SaveError } from "@/lib/hooks/useAutosave";
import type { PatternDoc } from "@/lib/pattern/schema";
import type { ShareState } from "@/lib/pattern/share";
import { Editor } from "./Editor";
import { EditorHeader } from "./EditorHeader";

type Props = { id: string; title: string; initialDoc: PatternDoc; initialShare: ShareState };

const ERROR_TOAST: Record<SaveError, MessageKey> = {
  auth: "save.signedOut",
  notFound: "save.gone",
  network: "save.failed",
  server: "save.failed",
  invalid: "save.failed",
};

function showSaveError(reason: SaveError) {
  toast.error(t(ERROR_TOAST[reason]));
}

/**
 * The creator's editor: owns `doc`, `title` and `share`. The props are initial values only, so a server
 * re-render (rename, auth-cookie refresh) never replaces what is on screen.
 */
export function EditorPage({ id, title: initialTitle, initialDoc, initialShare }: Props) {
  const [doc, setDoc] = useState(initialDoc);
  const [title, setTitle] = useState(initialTitle);
  const [share, setShare] = useState(initialShare);
  const save = useCallback((next: PatternDoc) => saveDoc(id, next), [id]);
  const { status, retry, flush } = useAutosave(doc, save, { onError: showSaveError });

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <EditorHeader
        id={id}
        title={title}
        doc={doc}
        status={status}
        retry={retry}
        flush={flush}
        onRenamed={setTitle}
        share={share}
        onShareChange={setShare}
      />
      <main className="min-h-0 flex-1">
        <Editor doc={doc} onChange={setDoc} />
      </main>
      <DevTestHooks doc={doc} />
    </div>
  );
}
