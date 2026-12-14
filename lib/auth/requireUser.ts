import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = { id: string; email: string };

// Data Access Layer: every server-side authorization decision goes through getUser().
export async function requireUser(): Promise<SessionUser> {
  // Auth must run for a real request, never in a prerender: with partialPrefetching,
  // cookies() resolves during the runtime prerender and supabase-js then reads Date.now().
  // connection() also throws inside "use cache", so an auth check can't be cached by mistake.
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/");
  return { id: data.user.id, email: data.user.email ?? "" };
}
