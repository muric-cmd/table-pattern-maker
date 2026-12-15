import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { t, type MessageKey } from "@/lib/i18n";
import { editorReducer, type Action } from "@/lib/pattern/ops";
import type { PatternDoc } from "@/lib/pattern/schema";

export type Commit = (action: Action, rejection?: MessageKey) => boolean;
/** Picks the toast for one rejected action; `doc` is the doc that action was applied to. */
export type Rejection = (action: Action, doc: PatternDoc) => MessageKey;
export type CommitMany = (actions: Action[], rejection?: Rejection) => boolean;

const DEFAULT_REJECTION: MessageKey = "editor.noRoom";

/**
 * Runs the reducer. The same reference back means the action was rejected: show the toast and
 * don't call onChange. The only place the editor turns a rejection into feedback.
 */
export function useCommit(
  doc: PatternDoc,
  onChange: (doc: PatternDoc) => void,
): { commit: Commit; commitMany: CommitMany } {
  const commit = useCallback<Commit>(
    (action, rejection = DEFAULT_REJECTION) => {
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

  // Applies the actions in order on a local doc and calls onChange once. Two `commit` calls in one
  // event would both start from the same `doc` and the second would overwrite the first.
  const commitMany = useCallback<CommitMany>(
    (actions, rejection = () => DEFAULT_REJECTION) => {
      let next = doc;
      let allAccepted = true;
      for (const action of actions) {
        const applied = editorReducer(next, action);
        if (applied === next) {
          toast.error(t(rejection(action, next)));
          allAccepted = false;
        }
        next = applied;
      }
      if (next !== doc) onChange(next);
      return allAccepted;
    },
    [doc, onChange],
  );

  return useMemo(() => ({ commit, commitMany }), [commit, commitMany]);
}
