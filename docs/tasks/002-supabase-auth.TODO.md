# 002: Supabase schema + Google auth

**Goal:** A database with secure per-user patterns, a public RPC that strips notes, and working Google sign-in/out with route protection.
**Depends on:** 000 · **Parallel with:** 001, 004 · **PRD refs:** FR-01, FR-02, FR-17, NFR-04, §6, §8, §10 (A8)

## Read first
- `docs/PRD.md` §4 (FR-01, FR-02, FR-17), §6, §8
- `node_modules/next/dist/docs/app/getting-started/proxy.md`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md`
- `node_modules/next/dist/docs/app/getting-started/route-handlers.md`
- `node_modules/next/dist/docs/app/guides/authentication.md`
- `node_modules/next/dist/docs/app/guides/data-security.md`
- Supabase docs: "Server-Side Auth for Next.js" (`@supabase/ssr`) and "Login with Google". Adapt `middleware` examples to Next 16 `proxy.ts`.

## Files
- `supabase/migrations/0001_patterns.sql`
- `lib/supabase/server.ts` (`createClient()` for Server Components, Server Actions and Route Handlers, using `cookies()`)
- `lib/supabase/client.ts` (`createClient()` for the browser)
- `lib/supabase/proxy.ts` (`updateSession(request)` helper)
- `proxy.ts` at the project root
- `app/page.tsx` (landing page with the sign-in button), `app/auth/callback/route.ts`, `app/auth/signout/route.ts`
- `components/auth/GoogleButton.tsx` (client: `supabase.auth.signInWithOAuth({ provider:'google', options:{ redirectTo: \`${location.origin}/auth/callback\` } })`)
- `docs/SETUP.md`
- `lib/i18n/en.ts` (add auth keys)

## Spec
**SQL (`0001_patterns.sql`)**: idempotent where possible.
1. `create extension if not exists pgcrypto with schema extensions;`
2. Table `public.patterns` exactly as in PRD §6. Default `doc` = `'{"version":1,"room":{"w":1000,"h":600},"objects":[]}'::jsonb`.
3. Trigger `set_updated_at` before update.
4. `alter table public.patterns enable row level security;`. Four policies for `authenticated`: select/update/delete `using (owner_id = (select auth.uid()))`, and insert `with check (owner_id = (select auth.uid()))`. **No anon policies.** Index on `owner_id`.
5. `create function public.get_shared_pattern(p_token text) returns jsonb language plpgsql security definer set search_path = '' stable`:
   - Select the row where `share_token = p_token and share_enabled`. If none, return `null`.
   - If `show_notes`, return `jsonb_build_object('title', title, 'doc', doc, 'show_notes', true)`.
   - Otherwise rebuild `doc` so that for each object with a `guests` key, every guest becomes `g - 'note'`, using `jsonb_agg` over `jsonb_array_elements` with `coalesce(..., '[]'::jsonb)`. Keep object order (`with ordinality`, `order by`).
6. `revoke all on function public.get_shared_pattern(text) from public; grant execute on function public.get_shared_pattern(text) to anon, authenticated;`

**Auth flow**
- `/`: a Server Component. If a session exists, `redirect('/patterns')`. Otherwise show the app name, a one-sentence explanation, and one big `GoogleButton` (full width on mobile, ≥ 48 px tall).
- `/auth/callback`: reads `code`, calls `exchangeCodeForSession`, and redirects to `/patterns`. On error, redirects to `/?error=auth` (the landing page then shows a friendly message).
- `/auth/signout`: POST only. Calls `signOut()` and redirects to `/` (303).
- `proxy.ts`: calls `updateSession`. For paths starting with `/patterns`, it redirects to `/` if there is no user. The matcher excludes `_next/static`, `_next/image`, `favicon.ico` and image files.
- Use `supabase.auth.getUser()` (not `getSession()`) for authorization decisions on the server.

## Out of scope
The dashboard UI (003), any patterns CRUD UI, email/password UI, and service-role keys.

## Tests to write first
- `supabase/tests/rls.sql` (run manually in the SQL editor; the steps are documented in SETUP.md): as user A, insert a row. As user B, `select` returns 0 rows. With `share_enabled=false` the RPC returns null. With `share_enabled=true, show_notes=false` the result contains no `"note"` key (`not (result::text like '%"note"%')`). With `show_notes=true` the notes are present.
- `e2e/auth.spec.ts`: signed out, `/patterns` redirects to `/`. The landing page shows the "Continue with Google" button. (Full Google login is not automated.)
- `lib/supabase/*.test.ts` is optional. Don't mock deeply.

## Acceptance criteria
- [ ] Sign in with Google locally lands on `/patterns` (a placeholder page is fine until 003). Sign out returns to `/`.
- [ ] A signed-out visit to `/patterns` redirects to `/`. A signed-in visit to `/` redirects to `/patterns`.
- [ ] RLS and RPC checks in `rls.sql` pass.
- [ ] Calling `supabase.rpc('get_shared_pattern', { p_token })` with the anon key from the browser behaves as specified.
- [ ] No service-role key anywhere in the repo.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/auth.spec.ts`

## Manual steps (human): also write these into `docs/SETUP.md`
1. **Supabase (prod)**: create a free project and copy the Project URL and publishable/anon key into `.env.local`. Run `0001_patterns.sql` in the SQL editor.
2. **Google Cloud Console** (free): create a project. Go to OAuth consent screen → External → app name, support email, scopes `email`, `profile`, `openid` → **Publish app** (basic scopes need no verification). Then go to Credentials → Create OAuth client ID → Web application:
   - Authorized JavaScript origins: `http://localhost:3000` (add the Vercel URL in 009)
   - Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`
3. **Supabase → Authentication → Providers → Google**: enable it and paste the Client ID and Secret.
4. **Supabase → Authentication → URL Configuration**: set Site URL to `http://localhost:3000` (change it in 009). Add `http://localhost:3000/**` to Redirect URLs.
5. **Supabase (dev/test, assumption A8)**: create a second free project, run the same SQL, enable the **Email** provider, and add two users with passwords (Authentication → Users → Add user, auto-confirm). Save the credentials in `.env.test.local` (git-ignored) as `E2E_SUPABASE_URL`, `E2E_SUPABASE_KEY`, `E2E_USER_A_EMAIL/PASSWORD`, `E2E_USER_B_EMAIL/PASSWORD`.
6. **Supabase MCP (for the Review prompt).** Connect it to the **dev/test project only**, in read-only mode. Never connect it to production.
   ```
   claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<DEV_PROJECT_REF>&read_only=true"
   ```
   Then run `/mcp` inside Claude Code and sign in to Supabase when asked. The project ref is in the dev project's URL (`https://<ref>.supabase.co`). Test it by asking Claude to "list tables in the public schema" through the Supabase MCP. It should show `patterns`.
