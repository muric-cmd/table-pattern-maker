# 002: Supabase schema + Google auth

**Goal:** A visitor opens `/`, taps **Continue with Google**, picks an account and lands on `/patterns`. Signed-out users can't reach `/patterns*`. The database holds per-user patterns behind RLS, plus a public RPC that strips notes.
**Depends on:** 000 · **Parallel with:** 001, 004 · **PRD refs:** FR-01, FR-02, FR-17, NFR-04, NFR-05, §6, §8, §10 (A8)

## Decisions (from the planning Q&A, 2026-12-13)
| # | Decision |
|---|---|
| D1 | One Supabase project now (**dev**, `juitvdkutbszprujluuu`). The **prod** project is created in 009 by following the "Production" checklist that this task writes into `docs/SETUP.md`. |
| D2 | **`proxy.ts` owns both FR-02 redirects**: signed-out `/patterns*` → `/`, signed-in `/` → `/patterns`. `app/page.tsx` stays fully static (no cookie read, no Suspense). Pages and actions still re-check the user (defence in depth). |
| D3 | The database part (migration 0001, RLS, `get_shared_pattern`) stays in 002. |
| D4 | The migration is applied **by the human in the Supabase SQL editor**. The reviewer verifies it through the read-only MCP. No Supabase CLI. |
| D5 | **The proxy uses `supabase.auth.getClaims()`** (fast local JWT check). **Server code (pages, Server Actions, Route Handlers) authorizes with `getUser()`** through `requireUser()`. This refines CLAUDE.md's "use getUser" rule: getUser stays mandatory for every authorization decision on the server. |
| D6 | After sign-in the user always lands on `/patterns`. There is no `next`/return-to parameter. |
| D7 | `/patterns` gets a **minimal placeholder**: "Signed in as {email}" + a **Sign out** button (form POST to `/auth/signout`). 003 replaces it. |
| D8 | On failure or cancel, the user returns to `/?error=auth`. The landing page shows a friendly line above the same button. |
| D9 | Google is called with `queryParams: { prompt: 'select_account' }` (always show the account chooser). |
| D10 | E2E covers the signed-out paths only. The email/password test login stays in **003**. |
| D11 | Add a server-only DAL helper `requireUser()` for 003/006/007 to reuse. |
| D12 | `.env.local.example` keeps the dev URL and publishable key (public by design). Add the blank `E2E_*` keys used by 003. |

## Read first
- `docs/PRD.md` §4 (FR-01, FR-02, FR-17), §5 (NFR-04, NFR-05), §6, §8
- `node_modules/next/dist/docs/app/getting-started/proxy.md`, `.../api-reference/file-conventions/proxy.md` (matcher, Node runtime, cookies on redirects)
- `node_modules/next/dist/docs/app/getting-started/route-handlers.md`
- `node_modules/next/dist/docs/app/guides/authentication.md` (DAL), `.../guides/authentication-with-cache-components.md`, `.../guides/data-security.md`
- Supabase docs: "Server-Side Auth for Next.js" (`@supabase/ssr`, `getClaims`) and "Login with Google". Adapt their `middleware.ts` examples to `proxy.ts`.

## Included behaviour
1. **Landing `/`** (static Server Component): app name, the existing tagline (`home.tagline`), and one big **Continue with Google** button (full width on mobile, ≥ 48 px tall, Google icon + text). If `?error=auth`, it shows "Sign-in didn't work. Please try again." above the button. Reading `searchParams` must not break the static shell: put the error line in a small client component that uses `useSearchParams()` inside `<Suspense>`.
2. **GoogleButton** (client): `signInWithOAuth({ provider: 'google', options: { redirectTo: \`${location.origin}/auth/callback\`, queryParams: { prompt: 'select_account' } } })`. While redirecting, the button is disabled and shows "Opening Google…". If the call returns an error, it shows a toast with the same friendly text and re-enables the button.
3. **`GET /auth/callback`**: reads `code` and calls `exchangeCodeForSession(code)`. On success it redirects to `/patterns`. If the code is missing, exchange fails, or Google sent `error=...`, it redirects to `/?error=auth`.
4. **`POST /auth/signout`**: calls `signOut()` and redirects to `/` with **303**. A GET returns 405 (the Route Handler exports only POST).
5. **`proxy.ts`**: calls `updateSession(request)`, which refreshes cookies and returns `{ response, hasUser }` via `getClaims()`. It then applies the pure decision function:
   - path `/patterns` or `/patterns/...` and no user → redirect `/`
   - path exactly `/` and a user → redirect `/patterns`
   - everything else (`/v/*`, `/auth/*`, …) → pass through.
   Redirect responses **must copy the refreshed Supabase cookies** from the session response, so a token refresh isn't lost. Matcher: everything except `_next/static`, `_next/image`, `favicon.ico` and image extensions.
6. **`requireUser()`** (`lib/auth/requireUser.ts`): creates the server client, calls `getUser()`, and returns the narrow `{ id, email }` or calls `redirect('/')`. Used by the placeholder page now, and by 003/006/007 later.
7. **`/patterns` placeholder** (`app/patterns/page.tsx`): the static header text plus, inside `<Suspense>`, a component that calls `requireUser()` and shows "Signed in as {email}" and a **Sign out** button (`<form action="/auth/signout" method="post">`, ≥ 44 px, icon + label).
8. **Database**: migration `supabase/migrations/0001_patterns.sql` (spec below) and the manual check script `supabase/tests/rls.sql`.
9. **Docs**: `docs/SETUP.md` (dev setup, the RLS check procedure, and a "Production (done in 009)" checklist).

## Excluded behaviour (out of scope)
- The dashboard list/CRUD UI, the real header (003). Any patterns CRUD UI or Server Actions.
- The email/password test-login route and E2E login helper (003).
- Return-to/`next` after login (D6). Account/profile pages, avatars.
- Any login method other than Google (PRD §3.3). No email/password UI in the app.
- A sign-out confirm dialog (sign-out is not destructive).
- The prod Supabase project and Vercel URLs (009). The Supabase CLI and automated migrations.
- Service-role keys, in any form.
- Changes to `next.config.ts` (`cacheComponents` stays on).

## Files
- `supabase/migrations/0001_patterns.sql`, `supabase/tests/rls.sql`
- `lib/supabase/server.ts`: `createClient()` for Server Components, Actions and Route Handlers (`await cookies()`, `getAll`/`setAll`, with `setAll` wrapped in try/catch for Server Components)
- `lib/supabase/client.ts`: `createClient()` for the browser (`createBrowserClient`)
- `lib/supabase/proxy.ts`: `updateSession(request): Promise<{ response: NextResponse; hasUser: boolean }>`
- `lib/supabase/env.ts`: reads `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and throws a clear error if either is missing
- `lib/auth/routes.ts`: the pure `authRedirect(pathname, hasUser): '/' | '/patterns' | null` and `isProtectedPath(pathname)`
- `lib/auth/routes.test.ts`
- `lib/auth/requireUser.ts`
- `proxy.ts` (project root)
- `app/page.tsx` (replaces the 000 placeholder), `components/auth/GoogleButton.tsx`, `components/auth/AuthErrorNotice.tsx`
- `app/auth/callback/route.ts`, `app/auth/signout/route.ts`
- `app/patterns/page.tsx` (placeholder; 003 overwrites it)
- `e2e/auth.spec.ts`
- `lib/i18n/en.ts` (auth keys), `.env.local.example` (add blank `E2E_*` keys), `docs/SETUP.md`

## Spec

### SQL: `0001_patterns.sql` (idempotent where possible)
1. `create extension if not exists pgcrypto with schema extensions;`
2. `public.patterns` exactly as in PRD §6. Default `doc` = `'{"version":1,"room":{"w":1000,"h":600},"objects":[]}'::jsonb`. Checks: `char_length(title) between 1 and 80` and `pg_column_size(doc) < 512000`. `share_token` default `translate(encode(extensions.gen_random_bytes(18),'base64'),'+/','-_')` (144 bits, 24 URL-safe chars).
3. `public.set_updated_at()` trigger function (`set search_path = ''`) plus a `before update` trigger.
4. `enable row level security`. Four policies `to authenticated`: select/update/delete `using (owner_id = (select auth.uid()))`, update also `with check (owner_id = (select auth.uid()))`, insert `with check (owner_id = (select auth.uid()))`. **No anon policies.** Add an index on `owner_id`. Run `revoke all on public.patterns from anon;`.
5. `public.get_shared_pattern(p_token text) returns jsonb language plpgsql security definer set search_path = '' stable`:
   - Select the row where `share_token = p_token and share_enabled`. If there is none, return `null`.
   - If `show_notes`, return `jsonb_build_object('title', title, 'doc', doc, 'show_notes', true)`.
   - Otherwise rebuild `doc.objects` so that every object with a `guests` key has each guest replaced by `g - 'note'`. Use `jsonb_agg(... order by ordinality)` over `jsonb_array_elements(...) with ordinality` and `coalesce(..., '[]'::jsonb)`, keep object order, and return `show_notes: false`.
6. `revoke all on function public.get_shared_pattern(text) from public;` `grant execute ... to anon, authenticated;`

### Auth plumbing
- Supabase clients follow the `@supabase/ssr` cookie `getAll`/`setAll` pattern. There is no `any`.
- `updateSession` mirrors the Supabase Next.js guide: it builds a `NextResponse.next({ request })`, creates the server client on request/response cookies, then calls `getClaims()`. **Nothing runs between client creation and `getClaims()`.**
- `getClaims()` verifies locally only when the project uses asymmetric JWT signing keys (the default for projects with `sb_publishable_` keys). Otherwise it falls back to a network call. Both are correct; record which one applies in Notes.
- The proxy is **only an optimistic gate** (D2/D5). Every page and Server Action that touches user data calls `requireUser()` (→ `getUser()`).

### i18n keys (`lib/i18n/en.ts`)
`auth.continueWithGoogle` "Continue with Google" · `auth.opening` "Opening Google…" · `auth.error` "Sign-in didn't work. Please try again." · `auth.signOut` "Sign out" · `auth.signedInAs` "Signed in as {email}" · `patterns.placeholder` "Your venues will appear here soon." · `common.loading` "Loading…"

## Prerequisites
- **Code:** 000 is `.DONE` (deps `@supabase/ssr` 0.12 and `@supabase/supabase-js` 2.120 are installed, plus the shadcn Button and Sonner). 001 is not needed.
- **Human, before implementing** (also in SETUP.md; see Manual steps 1–4): the Google OAuth client, the Google provider enabled in the dev project, the URL configuration, and `.env.local` filled in. The agent can write code without these, but AC 1 and AC 2 can't be checked until they're done.
- **`server-only`:** use `import 'server-only'` in `requireUser.ts` only if it resolves without adding a dependency (Next bundles it). Otherwise skip it and record that in Notes. Don't add packages.

## Tests to write first
1. `lib/auth/routes.test.ts` (Vitest, pure):
   - `/patterns`, `/patterns/abc`, `/patterns/abc/x` with no user → `/`
   - `/` with a user → `/patterns`
   - `/` with no user, `/v/tok` with or without a user, `/auth/callback`, `/patternsX` → `null`
   - `/patterns` with a user → `null`
2. `e2e/auth.spec.ts` (all 3 Playwright projects, signed out):
   - `/patterns` and `/patterns/123` redirect to `/`
   - `/` shows the "Continue with Google" button, at least 44 px tall and visible without scrolling at 390 px
   - `/auth/callback` (no code) and `/auth/callback?code=bogus` end on `/?error=auth`, and the error line is visible
   - a GET to `/auth/signout` returns 405
   - clicking the button navigates toward `accounts.google.com` or `*.supabase.co/auth/v1/authorize` (assert the request URL only; don't complete the login)
3. `supabase/tests/rls.sql` (run manually in the SQL editor as one `begin … rollback` transaction):
   - insert two fake `auth.users` rows (A, B)
   - as A (`set local role authenticated; set local request.jwt.claims = '{"sub":"<A>","role":"authenticated"}'`), insert a pattern with a guest that has a note → it succeeds, and `owner_id = A`
   - as A, insert with `owner_id = B` → it fails
   - as B, select returns 0 rows, and update/delete affect 0 rows
   - as `anon`, `select` from patterns fails (permission denied)
   - RPC with `share_enabled=false` → `null`. With the wrong token → `null`.
   - `share_enabled=true, show_notes=false` → `result::text not like '%"note"%'`, and guest names and object order are preserved
   - `show_notes=true` → the note is present
   - each check `raise exception`s on failure, so a clean run means pass

## Acceptance criteria
- [ ] AC1: Locally, the user signs in with Google (the account chooser appears) and lands on `/patterns`, which shows "Signed in as <email>". **Sign out** returns to `/`, and `/patterns` then redirects to `/`.
- [ ] AC2: A signed-out visit to `/patterns` or `/patterns/*` redirects to `/`. A signed-in visit to `/` redirects to `/patterns`. `/v/anything` is reachable signed out (404 for now is fine).
- [ ] AC3: A failed or cancelled login, or a bad callback, ends on `/` with the friendly message and a working button.
- [ ] AC4: After the human applies `0001_patterns.sql`, `rls.sql` runs clean. The MCP (`list_tables`, `execute_sql` read queries) shows `patterns` with RLS enabled, 4 policies, no anon policy, and execute on `get_shared_pattern` granted to anon.
- [ ] AC5: `supabase.rpc('get_shared_pattern', { p_token })` with the publishable key and no session returns the specified shape (null when off, notes stripped when hidden).
- [ ] AC6: `/` is prerendered static (the `pnpm build` output marks it static/○) and its bundle contains no konva or docx.
- [ ] AC7: No service-role or secret key anywhere (`git grep -n -i "service_role\|sb_secret"` is empty). No hard-coded UI strings. Touch targets ≥ 44 px.
- [ ] AC8: The proxy redirect preserves refreshed auth cookies (verified by code review against the Supabase guide, plus a manual check: stay signed in past one token refresh, or after reload).

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/auth.spec.ts`

## Implementation steps
1. Branch `task/002-supabase-auth`. Record `git rev-parse HEAD` in `## Notes`.
2. Read the "Read first" docs (especially the proxy and cache-components auth guides).
3. Write the tests first: `lib/auth/routes.test.ts`, `e2e/auth.spec.ts`, `supabase/tests/rls.sql`.
4. Write `0001_patterns.sql`. Ask the human to apply it to dev and run `rls.sql`. Confirm through the MCP (read-only).
5. Write `lib/supabase/env.ts`, `client.ts`, `server.ts`, `proxy.ts`, and `lib/auth/routes.ts` (make the unit test green), then `lib/auth/requireUser.ts`.
6. Write `proxy.ts` (matcher plus redirects that keep cookies).
7. Add the auth i18n keys. Then build `GoogleButton`, `AuthErrorNotice` and the new `app/page.tsx` (keep it static).
8. Write `app/auth/callback/route.ts` and `app/auth/signout/route.ts`.
9. Write the `app/patterns/page.tsx` placeholder (Suspense + `requireUser()` + Sign out form).
10. Update `.env.local.example` (add blank `E2E_SUPABASE_URL`, `E2E_SUPABASE_KEY`, `E2E_USER_A_EMAIL/PASSWORD`, `E2E_USER_B_EMAIL/PASSWORD`) and write `docs/SETUP.md`.
11. Run the full DoD. Check the 390 px, 915×412 and desktop layouts. Do the manual Google login loop if the human setup is done.
12. Record deviations in Notes (D5 getClaims usage, whether `server-only` was used, which JWT signing mode applies). Commit `test(002): …` then `feat(002): …`, and include `AGENTS.md` if `next dev` rewrote it.

## Manual steps (human): also written into `docs/SETUP.md`
1. **Google Cloud Console:** create a project → OAuth consent screen → External, app name, support email, scopes `openid email profile` → **Publish app**. Then Credentials → OAuth client ID → Web application:
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URI: `https://juitvdkutbszprujluuu.supabase.co/auth/v1/callback`
2. **Supabase (dev) → Authentication → Providers → Google:** enable it and paste the Client ID and Secret.
3. **Supabase (dev) → Authentication → URL Configuration:** set Site URL to `http://localhost:3000`, and add `http://localhost:3000/**` to Redirect URLs (and `http://<LAN-IP>:3000/**` for phone testing).
4. **`.env.local`:** copy `.env.local.example` (the dev URL and publishable key are already there).
5. **Apply the migration:** SQL editor → paste `supabase/migrations/0001_patterns.sql` → Run. Then paste `supabase/tests/rls.sql` → Run, and expect no exception.
6. **For 003 (can be done now):** in the dev project, enable the **Email** provider and add two users with passwords (Add user, auto-confirm). Put them in `.env.test.local` (git-ignored) as `E2E_SUPABASE_URL`, `E2E_SUPABASE_KEY`, `E2E_USER_A_EMAIL/PASSWORD`, `E2E_USER_B_EMAIL/PASSWORD`.
7. **Supabase MCP:** already connected, read-only, to the dev project. Never connect it to prod.
8. **Production (done in 009):** SETUP.md has a checklist: create the prod project → run `0001_patterns.sql` → enable Google (same OAuth client, add the prod Supabase callback as a second redirect URI) → set the Site URL and Redirect URLs to the Vercel URL → put the prod URL and publishable key in Vercel env. Email provider stays **off** in prod.

## Notes
- Starting revision: `54f1e0da45d18aeec43a3c936086cc773ced4372` (branch `task/002-supabase-auth`, created from `master`).

- **JWT signing mode (D5):** the dev project publishes an ES256 key at `/auth/v1/.well-known/jwks.json`, so `getClaims()` in the proxy verifies the token **locally** (no network call to Auth on each request). Server code still authorizes with `getUser()` via `requireUser()`.
- **`server-only`:** used in `lib/auth/requireUser.ts`. It resolves through Next's built-in alias (`next/dist/compiled/server-only`), so no package was added. Build is green with it.
- **Proxy redirects keep the session:** `redirectWithSession()` (`lib/supabase/proxy.ts`) copies every cookie from the refreshed session response, plus the `Cache-Control`/`Expires`/`Pragma` headers that `@supabase/ssr` 0.12 passes to `setAll` so CDNs never cache a response that sets auth cookies. The redirect also drops the query string (e.g. a signed-in `/?error=auth` goes to a clean `/patterns`).
- **Small additions beyond the spec, both in this task's files:** `isProtectedPath` also has its own unit tests; `/auth/callback` treats a request that has both `code` and `error` as a failure.
- **`.env.local`:** created locally by copying `.env.local.example` (git-ignored, public values only), so the dev server and E2E can run. Without it `lib/supabase/env.ts` throws a clear error.
- **Not verified by the agent (needs the human, per D4 / Manual steps 1–5):** the migration and `supabase/tests/rls.sql` have not been run against the dev project (the MCP is read-only and no local Postgres exists). The Google sign-in loop (AC1), the signed-in `/` → `/patterns` redirect (AC2, second half) and the token-refresh check (AC8) need the Google OAuth setup and a real login.
- **AC7 grep:** `git grep -n -i "service_role\|sb_secret"` only matches the task files that quote the command itself (`002`, `009`). No key appears in code or config.
- **E2E "heads to Google" test:** it intercepts the first request to `*.supabase.co/auth/v1/authorize` or `accounts.google.com` and fulfils it locally, so no request reaches Supabase or Google and no login is completed.
