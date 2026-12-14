import { test, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { e2eEnv, type TestUser } from "./env";

type JarCookie = { name: string; value: string };
type Session = { client: SupabaseClient; userId: string; cookies: JarCookie[] };

// One sign-in per user per worker (module state is per worker), so Auth rate limits are never hit.
const sessions = new Map<TestUser, Promise<Session>>();

async function signIn(user: TestUser): Promise<Session> {
  const { url, key, users } = e2eEnv();
  const jar = new Map<string, string>();
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookiesToSet) => {
        for (const { name, value } of cookiesToSet) {
          if (value) jar.set(name, value);
          else jar.delete(name);
        }
      },
    },
  });
  const { data, error } = await client.auth.signInWithPassword(users[user]);
  if (error || !data.user) {
    throw new Error(`E2E sign-in for user ${user} failed: ${error?.message ?? "no user"}`);
  }
  if (jar.size === 0) throw new Error(`E2E sign-in for user ${user} wrote no auth cookies.`);
  const cookies = [...jar].map(([name, value]) => ({ name, value }));
  return { client, userId: data.user.id, cookies };
}

export function sessionFor(user: TestUser): Promise<Session> {
  let session = sessions.get(user);
  if (!session) {
    session = signIn(user);
    sessions.set(user, session);
    session.catch(() => sessions.delete(user));
  }
  return session;
}

// Call after the app signs the user out: Supabase revokes that session everywhere.
export function forgetSession(user: TestUser): void {
  sessions.delete(user);
}

export async function loginAs(page: Page, user: TestUser): Promise<void> {
  const { cookies } = await sessionFor(user);
  const baseURL = test.info().project.use.baseURL ?? "http://localhost:3000";
  const context = page.context();
  await context.clearCookies();
  await context.addCookies(
    cookies.map(({ name, value }) => ({ name, value, url: baseURL, sameSite: "Lax" as const })),
  );
}
