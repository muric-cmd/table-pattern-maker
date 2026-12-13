# 003: Dashboard (list, create, rename, delete)

**Goal:** A signed-in creator sees their patterns and can create, rename and delete them. This task also sets up the E2E login helper that the later tasks use.
**Depends on:** 002 · **Parallel with:** 005, 008 · **PRD refs:** FR-01 (sign-out button), FR-03, FR-04, FR-05, NFR-02, §10 (A8)

## Read first
- `docs/PRD.md` §4 (FR-03…FR-05), §6, §10 A8
- `node_modules/next/dist/docs/app/getting-started/mutating-data.md`
- `node_modules/next/dist/docs/app/guides/server-actions.md`
- `node_modules/next/dist/docs/app/guides/forms.md`
- `node_modules/next/dist/docs/app/getting-started/fetching-data.md`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md` (params are async in recent Next versions; check this)

## Files
- `app/patterns/page.tsx` (Server Component)
- `app/patterns/actions.ts` (`'use server'`: `createPattern`, `renamePattern`, `deletePattern`)
- `components/dashboard/PatternCard.tsx`, `RenameDialog.tsx`, `DeleteDialog.tsx`, `NewPatternButton.tsx`
- `app/patterns/[id]/page.tsx`: a **placeholder only** ("Editor coming") so that the redirect works. 006 replaces it.
- `e2e/helpers/login.ts`, `app/test-login/route.ts` (test-only; see Spec)
- `e2e/dashboard.spec.ts`
- `lib/i18n/en.ts` (dashboard keys)

## Spec
- Header: app name on the left and a "Sign out" button on the right (a form POST to `/auth/signout`).
- List: `select id, title, updated_at from patterns order by updated_at desc` (RLS limits it to the owner). Each card shows the title, "Edited <relative time>" and a tap target that opens `/patterns/[id]`. It also has a "⋯" menu (or two visible buttons on desktop) with **Rename** and **Delete**.
- Empty state: an illustration-free message "No venues yet" and a large "New pattern" button.
- `createPattern()` inserts `{}` (DB defaults), then `redirect('/patterns/' + id)`.
- `renamePattern(id, title)` uses zod `title.trim()` 1–80, updates, then `revalidatePath('/patterns')`.
- `deletePattern(id)` uses an AlertDialog "Delete '<title>'? This can't be undone.", deletes, then revalidates.
- Every action gets the user with `getUser()`. Without a user, it throws/redirects.
- **E2E login (assumption A8):** `app/test-login/route.ts` returns 404 unless `process.env.E2E_TEST_LOGIN === '1'` **and** `NODE_ENV !== 'production'`. When enabled, it accepts POST `{email,password}`, calls `signInWithPassword` against the dev Supabase project, and sets the cookies. `e2e/helpers/login.ts` exposes `loginAs(page, 'A' | 'B')`. Playwright `webServer.env` sets `E2E_TEST_LOGIN=1` and points the Supabase env at the dev project.

## Out of scope
The editor itself, sharing, duplicate pattern, search, sorting options, thumbnails.

## Tests to write first
- `e2e/dashboard.spec.ts` (mobile + desktop):
  - User A: empty state is visible → New pattern → URL is `/patterns/<uuid>` → back → card "My venue" is visible.
  - Rename to "Birthday" → the card shows "Birthday". A blank name is refused with an inline error.
  - Delete with confirm → the card is gone. Cancel keeps the card.
  - User B does not see user A's pattern, and opening A's `/patterns/<id>` as B shows not-found (to be enforced by the 006 page; for now the placeholder must also use `notFound()` if the row isn't readable).
- Unit test: the zod title schema trims and rejects empty and >80 values.

## Acceptance criteria
- [ ] All the flows above work on a 390 px wide viewport, with buttons ≥ 44 px.
- [ ] `/test-login` returns 404 in a production build.
- [ ] No user-facing hard-coded strings.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/dashboard.spec.ts`

## Manual steps (human)
Make sure `.env.test.local` from 002 step 5 exists.
