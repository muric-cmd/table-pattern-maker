import type { KeyboardEvent } from "react";
import type { PatternDoc, Table } from "@/lib/pattern/schema";
import type { Commit } from "./useCommit";

/** What every part of the table sheet needs to save a field. */
export type SheetApi = {
  doc: PatternDoc;
  table: Table;
  commit: Commit;
  /** True from the moment the sheet starts closing: the close flush owns the drafts, so blurs must not save. */
  isClosing: () => boolean;
};

/**
 * 16 px text (iOS doesn't zoom on focus, and Base UI's keyboard handling stays on) and 44 px tall.
 * `md:text-base` overrides the shadcn Input's `md:text-sm`.
 */
export const SHEET_INPUT = "h-11 text-base md:text-base";

/** Enter saves a field by blurring it: the blur handler is the one place that saves. */
export function blurOnEnter(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  event.currentTarget.blur();
}
