"use server";

import type { SaveError } from "@/lib/hooks/useAutosave";
import { PatternDocSchema } from "@/lib/pattern/schema";
import { PatternIdSchema } from "@/lib/pattern/title";
import { createClient } from "@/lib/supabase/server";

/** The client adds `network` for thrown errors and timeouts. */
export type SaveResult = { ok: true } | { ok: false; reason: Exclude<SaveError, "network"> };

/**
 * FR-15 autosave. Never throws for expected failures, and never redirects: a signed-out creator
 * keeps the edits on screen (006 D4). No revalidation: it would re-render the editor route on
 * every save, and the dashboard re-fetches on navigation anyway.
 */
export async function saveDoc(id: string, doc: unknown): Promise<SaveResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "auth" };

  const parsedId = PatternIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, reason: "notFound" };
  const parsedDoc = PatternDocSchema.safeParse(doc);
  if (!parsedDoc.success) return { ok: false, reason: "invalid" };

  const { data, error } = await supabase
    .from("patterns")
    .update({ doc: parsedDoc.data })
    .eq("id", parsedId.data)
    .select("id");
  if (error) return { ok: false, reason: "server" };
  if (data.length === 0) return { ok: false, reason: "notFound" };
  return { ok: true };
}
