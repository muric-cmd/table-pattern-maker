import type { TestUser } from "./env";
import { sessionFor } from "./login";

// Runs as the user's own session, so RLS limits it to that user's rows.
export async function deleteAllPatterns(user: TestUser): Promise<void> {
  const { client, userId } = await sessionFor(user);
  const { error } = await client.from("patterns").delete().eq("owner_id", userId);
  if (error) throw new Error(`Could not delete user ${user}'s patterns: ${error.message}`);
}

export async function createPatternAs(user: TestUser, title: string): Promise<string> {
  const { client } = await sessionFor(user);
  const { data, error } = await client.from("patterns").insert({ title }).select("id").single();
  if (error || !data) throw new Error(`Could not create a pattern as ${user}: ${error?.message}`);
  return (data as { id: string }).id;
}

export async function seedDocAs(user: TestUser, id: string, doc: unknown): Promise<void> {
  const { client } = await sessionFor(user);
  const { error } = await client.from("patterns").update({ doc }).eq("id", id);
  if (error) throw new Error(`Could not seed pattern ${id} as ${user}: ${error.message}`);
}
