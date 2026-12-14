"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/requireUser";
import type { MessageKey } from "@/lib/i18n";
import { PatternIdSchema, parseTitle } from "@/lib/pattern/title";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: MessageKey; field?: "title" };

const GENERIC: ActionResult = { ok: false, error: "dashboard.error.generic" };
const NOT_FOUND: ActionResult = { ok: false, error: "dashboard.error.notFound" };

function titleFrom(formData: FormData) {
  return parseTitle(formData.get("title"));
}

function idFrom(formData: FormData): string | null {
  const result = PatternIdSchema.safeParse(formData.get("id"));
  return result.success ? result.data : null;
}

export async function createPattern(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireUser();
  const title = titleFrom(formData);
  if (!title.ok) return { ok: false, error: title.error, field: "title" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("patterns")
    .insert({ title: title.title })
    .select("id")
    .single();
  if (error || !data) return GENERIC;

  revalidatePath("/patterns");
  redirect(`/patterns/${data.id}`);
}

export async function renamePattern(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireUser();
  const id = idFrom(formData);
  if (!id) return NOT_FOUND;
  const title = titleFrom(formData);
  if (!title.ok) return { ok: false, error: title.error, field: "title" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("patterns")
    .update({ title: title.title })
    .eq("id", id)
    .select("id");
  if (error) return GENERIC;
  if (data.length === 0) return NOT_FOUND;

  revalidatePath("/patterns");
  return { ok: true };
}

export async function deletePattern(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireUser();
  const id = idFrom(formData);
  if (!id) return NOT_FOUND;

  const supabase = await createClient();
  const { data, error } = await supabase.from("patterns").delete().eq("id", id).select("id");
  if (error) return GENERIC;
  if (data.length === 0) return NOT_FOUND;

  revalidatePath("/patterns");
  return { ok: true };
}
