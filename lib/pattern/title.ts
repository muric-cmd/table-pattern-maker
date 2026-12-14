import { z } from "zod";
import type { MessageKey } from "@/lib/i18n";

// Matches the DB check `char_length(title) between 1 and 80`.
export const TITLE_MAX = 80;

export const TitleSchema = z.string().trim().min(1).max(TITLE_MAX);
export const PatternIdSchema = z.uuid();

export type TitleError = Extract<
  MessageKey,
  "dashboard.error.titleRequired" | "dashboard.error.titleTooLong"
>;
export type ParsedTitle = { ok: true; title: string } | { ok: false; error: TitleError };

// A missing value counts as blank; only an over-long title gets the "too long" message.
export function parseTitle(raw: unknown): ParsedTitle {
  const result = TitleSchema.safeParse(raw ?? "");
  if (result.success) return { ok: true, title: result.data };
  const tooLong = result.error.issues.some((issue) => issue.code === "too_big");
  return {
    ok: false,
    error: tooLong ? "dashboard.error.titleTooLong" : "dashboard.error.titleRequired",
  };
}
