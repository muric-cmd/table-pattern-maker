"use server";

import { z } from "zod";
import { newShareToken, type ShareState } from "@/lib/pattern/share";
import { PatternIdSchema } from "@/lib/pattern/title";
import { createClient } from "@/lib/supabase/server";

export type ShareError = "auth" | "notFound" | "invalid" | "server";
export type ShareResult = { ok: true; state: ShareState } | { ok: false; reason: ShareError };

type ShareRow = { share_enabled: boolean; share_token: string; show_notes: boolean };
type ShareUpdate = Partial<ShareRow>;

const SHARE_COLUMNS = "share_enabled, share_token, show_notes";
const FlagSchema = z.boolean();

/**
 * One RLS-scoped update of this venue's share fields. Returns the row's real state, so the UI never shows
 * a link that isn't live (007 D12). No revalidation: it would re-render the editor route (006).
 */
async function updateShare(id: string, values: () => ShareUpdate | null): Promise<ShareResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, reason: "auth" };

  const parsedId = PatternIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, reason: "notFound" };
  const update = values();
  if (!update) return { ok: false, reason: "invalid" };

  const { data, error } = await supabase
    .from("patterns")
    .update(update)
    .eq("id", parsedId.data)
    .select(SHARE_COLUMNS);
  if (error) return { ok: false, reason: "server" };
  const row = (data as ShareRow[])[0];
  if (!row) return { ok: false, reason: "notFound" };
  return { ok: true, state: { shareEnabled: row.share_enabled, shareToken: row.share_token, showNotes: row.show_notes } };
}

function flag(value: unknown): boolean | null {
  const parsed = FlagSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** FR-16. Turning off also replaces the token in the same update, so the old link is dead for good (D2). */
export async function setSharing(id: string, enabled: unknown): Promise<ShareResult> {
  return updateShare(id, () => {
    const on = flag(enabled);
    if (on === null) return null;
    return on ? { share_enabled: true } : { share_enabled: false, share_token: newShareToken() };
  });
}

/** FR-17: notes are stripped in SQL (`get_shared_pattern`) while this is off. */
export async function setShowNotes(id: string, show: unknown): Promise<ShareResult> {
  return updateShare(id, () => {
    const on = flag(show);
    return on === null ? null : { show_notes: on };
  });
}

/** FR-16 "Generate new link": the old link stops working at once. */
export async function regenerateLink(id: string): Promise<ShareResult> {
  return updateShare(id, () => ({ share_token: newShareToken() }));
}
