import { useCallback } from "react";
import { toast } from "sonner";
import { t, type MessageKey } from "@/lib/i18n";
import { editorReducer, type Action } from "@/lib/pattern/ops";
import type { PatternDoc } from "@/lib/pattern/schema";

export type Commit = (action: Action, rejection?: MessageKey) => boolean;

/**
 * Runs the reducer. The same reference back means the action was rejected: show the toast and
 * don't call onChange. The only place the editor turns a rejection into feedback.
 */
export function useCommit(doc: PatternDoc, onChange: (doc: PatternDoc) => void): Commit {
  return useCallback(
    (action, rejection = "editor.noRoom") => {
      const next = editorReducer(doc, action);
      if (next === doc) {
        toast.error(t(rejection));
        return false;
      }
      onChange(next);
      return true;
    },
    [doc, onChange],
  );
}
