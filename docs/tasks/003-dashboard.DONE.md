# 003: Dashboard (list, create, rename, delete)

**Goal:** A signed-in creator lands on a clean `/patterns` dashboard. It lists their venue patterns, and they can create (with a name), open, rename and delete them. This task also provides the E2E `loginAs()` helper that later tasks use.
**Depends on:** 002 · **Parallel with:** 005, 008 · **PRD refs:** FR-01 (sign-out in the header), FR-03, FR-04, FR-05, NFR-02, NFR-07, §6, §8, §10 (A8)

## Decisions (from the planning Q&A, 2026-12-14)
| # | Decision |
|---|---|
| D1 | Each card always shows two visible buttons with an icon and a label: **Rename** and **Delete**. This is the same on every screen size. There is no "⋯" menu and no DropdownMenu component. |
| D2 | The list is a responsive grid: 1 column below 640 px, 2 columns from 640 px, and 3 columns from 1024 px. |
| D3 | **New pattern** is a **sticky bottom button on every screen size** (portrait, landscape and desktop). It is full width on phones, and centred with a max width on wide screens. |
| D4 | The header shows the app name on the left and **Sign out** on the right. It does not show the email. |
| D5 | **New pattern opens a "Name your venue" dialog** with the name prefilled as "My venue" and selected. **Create** inserts the row and opens `/patterns/<id>`. This refines PRD FR-04: the default title and the empty 1000×600 room are unchanged, but there is one confirm step. |
| D6 | "Edited …" is relative up to 7 days and a short date after that (see Spec). It comes from a pure, unit-tested function and is rendered on the client so the user's own clock and timezone are used. |
| D7 | Feedback: while an action runs, its button shows a spinner and the dialog's buttons are disabled. On success there is a short toast ("Venue renamed", "Venue deleted"). On failure the dialog stays open, the input keeps its value, and an error toast appears. |
| D8 | A card shows the title, "Edited …", and a **"Link on"** badge (link icon + text) when `share_enabled` is true. The dashboard never selects `doc`. |
| D9 | **There is no test-login route in the app.** `e2e/helpers/login.ts` signs in with email/password in the Playwright (Node) process using `@supabase/ssr`, then adds the resulting auth cookies to the browser context. The app ships no test-only code. PRD assumption A8 (email test users on the dev project only) still holds. |
| D10 | `dashboard.spec.ts` runs **serially** (`mode: 'serial'`, `--workers=1`) and starts each test from a clean slate. A helper deletes all of the test user's patterns through that user's own session (RLS allows owners to delete). |
| D11 | Empty state: a centred "No venues yet" heading plus one line, "Tap New pattern to draw your first venue." The only create button is the sticky bottom one. |

## Read first
- `docs/PRD.md` §4 (FR-01, FR-03…FR-05), §5 (NFR-02, NFR-07), §6, §8, §10 (A8)
- `docs/tasks/002-supabase-auth.DONE.md`: Decisions D2, D5 and D11, and the Notes on `requireUser()` + `connection()`
- `node_modules/next/dist/docs/app/getting-started/mutating-data.md`
- `node_modules/next/dist/docs/app/getting-started/revalidating.md` and `.../api-reference/functions/refresh.md`
- `node_modules/next/dist/docs/app/guides/server-actions.md`, `.../guides/forms.md`
- `node_modules/next/dist/docs/app/getting-started/fetching-data.md`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md` (params are async)
- `node_modules/next/dist/docs/app/api-reference/file-conventions/not-found.md`
- `node_modules/next/dist/docs/app/guides/authentication-with-cache-components.md` (`cacheComponents` + `partialPrefetching` are on)
- Supabase docs: "Server-Side Auth for Next.js" (`createServerClient` cookie `getAll`/`setAll`). The E2E helper reuses this pattern.

## Included behaviour
1. **Header** (`/patterns`): the app name on the left and a **Sign out** button on the right (`<form action="/auth/signout" method="post">`, icon + label, ≥ 44 px). This replaces the 002 placeholder entirely, including "Signed in as {email}".
2. **List** (Server Component inside `<Suspense>`, with a "Loading…" fallback): `requireUser()`, then
   `select id, title, updated_at, share_enabled from patterns where owner_id = <user.id> order by updated_at desc`.
   RLS already limits the rows to the owner. The explicit `owner_id` filter is defence in depth and uses the index. `doc` is **never** selected.
   - Page heading: "Your venues" (`h1`).
   - Grid per D2. Each **PatternCard** has:
     - a large tap target (title + "Edited …") that links to `/patterns/<id>`. Long titles are truncated with an ellipsis, and the full title is in the accessible name.
     - the "Link on" badge (D8), only when sharing is on
     - the **Rename** and **Delete** buttons (D1), each ≥ 44 px with icon + label
   - If the query fails, show an inline line, "Couldn't load your venues. Please reload the page.", instead of crashing.
3. **Empty state** (D11), when the list has 0 rows.
4. **Sticky "New pattern" bar** (D3): `position: fixed` at the bottom, with a background and a top border. It respects `env(safe-area-inset-bottom)`. The button is ≥ 48 px tall with a "+" icon and the label "New pattern". The page gets enough bottom padding that the last card is never hidden behind the bar. It is visible in both the empty and non-empty states.
5. **Create** (D5): the button opens a `Dialog` titled "Name your venue". The `Input` is prefilled with "My venue", autofocused and selected, with `maxLength=80`. The buttons are **Cancel** and **Create**, and Enter submits. Create calls `createPattern`. On success the user goes to `/patterns/<new id>`. A blank name shows the inline error "Please type a name." under the input, and nothing is created.
6. **Rename**: a `Dialog` titled "Rename venue". The input is prefilled with the current title and selected, with `maxLength=80`. The buttons are **Cancel** and **Save**, and Enter submits. A blank name (after trimming) shows the same inline error and nothing is saved. On success the dialog closes, the card shows the new title, and the "Venue renamed" toast appears. The card moves to the top of the list because `updated_at` changes. That is expected.
7. **Delete**: an `AlertDialog` saying "Delete “{title}”? This can't be undone." The buttons are **Cancel** (default focus) and **Delete** (destructive style). On success the card disappears and the "Venue deleted" toast appears. Deleting the last pattern shows the empty state.
8. **Server Actions** (`app/patterns/actions.ts`, `'use server'`). Each one: `requireUser()` → zod-validate the input → write with the server client → re-render the dashboard → return `ActionResult`.
   - `createPattern(prev, formData)`: validates `title`, then `insert({ title }).select('id').single()`. `doc`, the sharing defaults and `owner_id` come from DB defaults. Re-render `/patterns`, then `redirect('/patterns/' + id)`.
   - `renamePattern(prev, formData)`: validates `id` (uuid) + `title`, then `update({ title }).eq('id', id).select('id')`. 0 rows means `{ ok: false, error: 'dashboard.error.notFound' }`.
   - `deletePattern(prev, formData)`: validates `id`, then `delete().eq('id', id).select('id')`. 0 rows is handled the same way.
   - `type ActionResult = { ok: true } | { ok: false; error: MessageKey; field?: 'title' }`. Validation errors set `field: 'title'`, and the dialog shows them inline. Other errors are shown as a toast.
   - Re-rendering: use whatever the installed docs prescribe for an **uncached, dynamic** page after a mutation (`revalidatePath('/patterns')` or `refresh()` from `next/cache`). Record the choice in Notes. Going back from `/patterns/<id>` after a create must show the new card.
   - The client components use `useActionState` + `<form action={…}>`. The ID is a hidden input.
9. **Title rules** (pure, in `lib/pattern/title.ts`): `TitleSchema = z.string().trim().min(1).max(80)` and `PatternIdSchema = z.uuid()`. Both the dialogs (for an instant inline error) and the actions (authoritative) use them. They match the DB check `char_length(title) between 1 and 80`.
10. **Edited time** (pure, in `lib/dashboard/editedLabel.ts`): `editedLabel(updatedAt: Date, now: Date): string`. It builds its text through `t()`:
    - < 60 s → "Edited just now"
    - < 60 min → "Edited 1 minute ago" / "Edited {n} minutes ago"
    - < 24 h → "Edited 1 hour ago" / "Edited {n} hours ago"
    - < 48 h → "Edited yesterday"
    - < 7 days → "Edited {n} days ago"
    - otherwise → "Edited {date}", where `{date}` = `Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })`, e.g. "Edited 3 Dec 2026"
    - a future timestamp (clock skew) → "Edited just now"
    `components/dashboard/EditedTime.tsx` (client) renders `<time dateTime={iso}>`. It avoids a hydration mismatch by rendering the label only on the client (`useSyncExternalStore` with a `null` server snapshot, and a fixed-height empty span on the server). Check the installed docs for the recommended pattern and record it in Notes.
11. **`/patterns/[id]` placeholder** (006 replaces it): `const { id } = await params`. An invalid uuid calls `notFound()`. Then `requireUser()` → `select id, title` by id (RLS). No row calls `notFound()`. Otherwise it shows the title, "The editor is coming soon.", and a "← Back to your venues" link (≥ 44 px). It renders its data inside `<Suspense>` (cacheComponents).
12. **E2E helpers** (D9, D10):
    - `e2e/helpers/env.ts`: loads `.env.test.local` with `process.loadEnvFile` (Node ≥ 20.12; the repo uses 26). It throws a clear message naming every missing `E2E_*` key. It refuses to run if `E2E_SUPABASE_URL` is not the dev project URL that `.env.local.example` declares (guard against prod).
    - `e2e/helpers/login.ts`: `loginAs(page: Page, user: 'A' | 'B'): Promise<void>`. It creates a `createServerClient` with an in-memory cookie jar, calls `signInWithPassword`, and adds every jar cookie (including chunked `sb-…-auth-token.N` ones) to `page.context()` for the Playwright `baseURL`. It caches the cookies per user per worker so it doesn't hit Auth rate limits.
    - `e2e/helpers/patterns.ts`: `deleteAllPatterns(user)` signs in as that user (supabase-js, publishable key) and runs `delete().eq('owner_id', uid)`. RLS restricts it to that user's rows. `createPatternAs(user, title)` is a seed helper for the B-isolation test.
13. **i18n keys** in `lib/i18n/en.ts` (all text goes through `t()`), for example: `dashboard.heading` "Your venues" · `dashboard.empty.title` "No venues yet" · `dashboard.empty.hint` "Tap New pattern to draw your first venue." · `dashboard.new` "New pattern" · `dashboard.linkOn` "Link on" · `dashboard.rename` "Rename" · `dashboard.delete` "Delete" · `dashboard.create.title` "Name your venue" · `dashboard.create.submit` "Create" · `dashboard.create.pending` "Creating…" · `dashboard.rename.title` "Rename venue" · `dashboard.rename.submit` "Save" · `dashboard.delete.confirm` "Delete “{title}”? This can't be undone." · `dashboard.toast.renamed` "Venue renamed" · `dashboard.toast.deleted` "Venue deleted" · `dashboard.error.titleRequired` "Please type a name." · `dashboard.error.titleTooLong` "Use 80 characters or fewer." · `dashboard.error.generic` "Something went wrong. Please try again." · `dashboard.error.notFound` "This venue no longer exists." · `dashboard.error.load` "Couldn't load your venues. Please reload the page." · `dashboard.edited.*` (the 10 variants above) · `dashboard.titleLabel` "Name" · `common.cancel` "Cancel" · `common.save` "Save" · `placeholder.editorSoon` "The editor is coming soon." · `placeholder.back` "Back to your venues". Remove `patterns.placeholder` and `auth.signedInAs` if nothing else uses them.

## Excluded behaviour (out of scope)
- The editor itself (004/006), sharing controls and the share dialog (007), export (008).
- Duplicate pattern, search, filter, sorting options, pagination, thumbnails or previews, table/guest counts on cards, bulk delete, undo after delete, a trash bin.
- Renaming from the editor (006 excludes it too).
- Showing the email or an avatar in the header (D4). Account or profile pages.
- Any per-user pattern-count limit, and title uniqueness (duplicate titles are allowed).
- Any test-login route or other test-only code in `app/` (D9).
- Schema/migration changes, new SQL functions, service-role keys, `next.config.ts` changes.
- New npm dependencies. The shadcn DropdownMenu is not added (D1). Use only the existing `components/ui/*` (Button, Dialog, AlertDialog, Input, Label, Sonner).
- Serbian strings and a language toggle (102).

## Files
- `app/patterns/page.tsx` (replaces the 002 placeholder; Server Component)
- `app/patterns/actions.ts` (`'use server'`: `createPattern`, `renamePattern`, `deletePattern`)
- `app/patterns/[id]/page.tsx` (placeholder only; 006 replaces it)
- `components/dashboard/DashboardHeader.tsx`, `PatternList.tsx` (server), `PatternCard.tsx`, `EmptyState.tsx`, `NewPatternBar.tsx` (client, owns the create dialog), `RenameDialog.tsx` (client), `DeleteDialog.tsx` (client), `EditedTime.tsx` (client)
- `lib/pattern/title.ts` + `lib/pattern/title.test.ts`
- `lib/dashboard/editedLabel.ts` + `lib/dashboard/editedLabel.test.ts`
- `components/dashboard/RenameDialog.test.tsx` (Testing Library: inline error, no submit on blank)
- `e2e/helpers/env.ts`, `e2e/helpers/login.ts`, `e2e/helpers/patterns.ts`
- `e2e/dashboard.spec.ts`
- `lib/i18n/en.ts` (dashboard keys)
- `docs/SETUP.md` §6: replace any mention of a test-login route, and explain that `loginAs()` reads `.env.test.local`.

## Prerequisites
- **Code:** 002 is `.DONE` (`requireUser()`, server client, proxy guard, `patterns` table with RLS). Shadcn Dialog, AlertDialog, Input, Label, Button and Sonner are already in `components/ui/`. Check that the Sonner `<Toaster />` is mounted in `app/layout.tsx`. If it isn't, mounting it is part of this task (record that in Notes).
- **Human, before the E2E can run** (SETUP.md §6): the Email provider is enabled on the **dev** project, two auto-confirmed users A and B exist, and `.env.test.local` contains `E2E_SUPABASE_URL`, `E2E_SUPABASE_KEY`, `E2E_USER_A_EMAIL/PASSWORD`, `E2E_USER_B_EMAIL/PASSWORD`. `.env.local` points at the same dev project (the cookies must match the project the app uses).
- **Not required:** 001, 004, 005, 008.

## Tests to write first
1. `lib/pattern/title.test.ts`: `"  Birthday  "` → `"Birthday"`; `""` and `"   "` are rejected; exactly 80 chars is accepted; 81 is rejected; a valid UUID passes `PatternIdSchema` and `"123"` fails.
2. `lib/dashboard/editedLabel.test.ts` (fixed `now`): 10 s → just now; 1 min → "1 minute ago"; 59 min → "59 minutes ago"; 1 h → "1 hour ago"; 23 h → "23 hours ago"; 30 h → "yesterday"; 3 days → "3 days ago"; 6.9 days → "6 days ago"; 7 days → a date label "Edited 7 Dec 2026"; a future date → just now.
3. `components/dashboard/RenameDialog.test.tsx`: clearing the input and pressing Save shows "Please type a name." and does **not** call the action. Typing a valid name calls it with the trimmed title.
4. `e2e/dashboard.spec.ts` (projects **mobile**, **mobile-landscape**, **desktop**; `test.describe.configure({ mode: 'serial' })`; `beforeEach`: `deleteAllPatterns('A')` + `loginAs(page, 'A')`):
   - Empty state: "No venues yet" is visible, and the sticky "New pattern" button is visible without scrolling and ≥ 44 px tall.
   - Create: New pattern → the dialog shows "My venue" → change it to "Garden party" → Create → the URL matches `/patterns/<uuid>` and the placeholder shows "Garden party" → go back → the "Garden party" card is visible and shows "Edited just now".
   - Create with a blank name → inline error, the URL stays `/patterns`, and no card appears.
   - Rename: seed one pattern → Rename → "Birthday" → Save → the card shows "Birthday" and the "Venue renamed" toast appears. A blank name shows the inline error and the old title stays.
   - Delete: Cancel keeps the card. Delete → confirm → the card is gone, the "Venue deleted" toast appears, and the empty state shows.
   - The last card is fully visible above the sticky bar after scrolling to the bottom (seed 7 patterns).
   - Isolation: seed a pattern as A, then `loginAs(page, 'B')` → B's dashboard doesn't show it, and opening A's `/patterns/<id>` as B shows the 404 page.
   - Sign out: the header button → lands on `/`.

## Acceptance criteria
- [ ] AC1: A signed-in user sees their own patterns only, newest edit first, each with the title, "Edited …", Rename, Delete, and "Link on" when sharing is on. User B never sees user A's patterns (RLS, plus the E2E isolation test).
- [ ] AC2: New pattern → name dialog (prefilled "My venue") → Create opens `/patterns/<id>`. The new row has the DB defaults: the 1000×600 empty room, sharing off, notes hidden (check with a read-only MCP query).
- [ ] AC3: Rename accepts 1–80 characters after trimming. Blank or too long is refused with an inline error, both in the client and in the server action (the action is tested by posting a blank title).
- [ ] AC4: Delete asks for confirmation, Cancel keeps the pattern, and Delete removes it permanently.
- [ ] AC5: The empty state shows "No venues yet" with the hint, and the sticky New pattern button.
- [ ] AC6: At 390×844, 915×412 and desktop, every button is ≥ 44 px with an icon and a text label, nothing overflows horizontally, and the sticky bar never covers the last card.
- [ ] AC7: Every Server Action calls `requireUser()` (→ `getUser()`) and validates with zod before writing. The dashboard query never selects `doc`.
- [ ] AC8: The app contains no test-only route or code (`git grep -n "test-login\|E2E_" -- app components lib proxy.ts` is empty).
- [ ] AC9: No hard-coded user-facing strings. Pending, success and error feedback work as described in D7.
- [ ] AC10: `/patterns/<id>` for a missing, foreign or malformed id shows the 404 page.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/dashboard.spec.ts --workers=1`

## Implementation steps
1. Branch `task/003-dashboard` from `master`. Record `git rev-parse HEAD` in `## Notes`.
2. Read the "Read first" docs, especially revalidating/refresh, forms + `useActionState`, and cacheComponents with dynamic routes.
3. Check the human prerequisites (`.env.test.local`, test users). If they're missing, write the code anyway and report the E2E as blocked.
4. Write the tests first: `title.test.ts`, `editedLabel.test.ts`, `RenameDialog.test.tsx`, then the E2E helpers and `dashboard.spec.ts`.
5. Write `lib/pattern/title.ts` and `lib/dashboard/editedLabel.ts`, and add the i18n keys. Make the unit tests green.
6. Write `app/patterns/actions.ts` (requireUser → zod → write → re-render → result/redirect).
7. Build the components: header, list + card + Link-on badge, `EditedTime`, empty state, sticky `NewPatternBar` with the create dialog, rename dialog, delete AlertDialog. Then build `app/patterns/page.tsx`.
8. Build the `/patterns/[id]` placeholder (`await params`, uuid check, `notFound()`, Suspense).
9. Update `docs/SETUP.md` §6 for the cookie-injection login.
10. Run the full DoD. Check 390 px, 915×412 and desktop by hand in the browser (bottom padding, truncation, focus returning to the trigger after dialogs close).
11. Write Notes: the revalidate/refresh choice, the hydration pattern for `EditedTime`, whether the Toaster had to be mounted, and the D9 consequence for 009 (below). Commit `test(003): …` then `feat(003): …`, and include `AGENTS.md` if `next dev` rewrote it.

## Notes for other tasks (do not edit their files in 003)
- **009** step 2 checks that `/test-login` returns 404. Because of D9 that route never exists, so the check passes trivially. The human may want to drop it from 009.
- **006 / 103:** `loginAs(page, 'A' | 'B')` keeps the signature that 006 expects. `dashboard.spec.ts` wipes user A's patterns. In a full-suite run it must not run in parallel with other specs that use A (103 should order it or give it its own user).

## Manual steps (human)
1. If not done yet (SETUP.md §6): enable Email on the **dev** project, add users A and B (auto-confirm), and fill in `.env.test.local`.
2. After the agent reports, open `/patterns` on a real phone (`pnpm dev -H 0.0.0.0`) with your Google account: create, rename and delete one venue, and check that the sticky button sits above the home indicator.

## Notes
- Starting Git revision: `279d8d3ee296d0e6cce0ea9c44ea96b9adf95d7f` (branch `task/003-dashboard`).
- **Status: code done, E2E blocked.** `.env.test.local` doesn't exist yet (the SETUP.md §6 human prerequisite). `dashboard.spec.ts` stops at the first `deleteAllPatterns('A')` with "E2E login needs E2E_SUPABASE_URL, … in .env.test.local". All other DoD steps are green.
- **Re-rendering after a mutation: `revalidatePath('/patterns')`.** The installed docs say that from a Server Action it updates the UI right away when you're on that path, and it also clears the client's previously visited and prefetched pages. That's why going back from `/patterns/<id>` after a create shows the new card. `refresh()` was not used because its docs say it does *not* clear prefetched routes (the placeholder's Back link prefetches `/patterns`). In `createPattern`, `revalidatePath` runs before `redirect`, as the docs require.
- **Hydration pattern for `EditedTime`: `use(browser())` inside `<Suspense>`, not `useSyncExternalStore`.** The installed docs (`guides/single-page-applications.md` "Rendering components only in the browser" and `guides/preventing-flash-before-hydration.md`) recommend this React 19.3 API for client-specific content such as a local date. The intent is the same: the server and the first paint get a fixed-height empty `<span class="h-5">` fallback, and the label is computed only in the browser with the user's own clock and timezone.
- **Toaster:** already mounted in `app/layout.tsx` (no change).
- **Redirect after create:** when an action redirects, the client-side promise rejects with a Next router error. `components/dashboard/runAction.ts` re-throws it with `unstable_rethrow` (so Next navigates) and turns any other thrown error (network, server crash) into `dashboard.error.generic`, which shows as a toast (D7).
- **Small additions inside this task's scope:**
  - Shared helpers `components/dashboard/TitleForm.tsx` (the name field + Cancel/submit shared by the create and rename dialogs), `PendingIcon.tsx` and `runAction.ts`. These files are not in the Files list. They exist to avoid duplicating the dialog form.
  - `parseTitle()` in `lib/pattern/title.ts` maps zod issues to `dashboard.error.titleRequired` / `titleTooLong`, and both the dialogs and the actions use it. `TITLE_MAX = 80` drives the input's `maxLength`.
  - Extra i18n keys: `dashboard.defaultTitle` ("My venue"), `dashboard.rename.pending` ("Saving…"), `dashboard.delete.title` ("Delete venue", the AlertDialog title), `dashboard.delete.pending` ("Deleting…"). `dashboard.edited.*` has 8 variants, not 10: justNow, minute, minutes, hour, hours, yesterday, days, date. A future timestamp reuses justNow. Removed `patterns.placeholder` and `auth.signedInAs`. Kept `common.loading` (Suspense fallbacks).
  - A malformed `id` in rename/delete returns `dashboard.error.notFound` (no such venue can exist).
  - The dialogs hide shadcn's small icon-only close (×) button (`showCloseButton={false}`) because it is under 44 px. Cancel and Esc close them.
  - The form sits inside `DialogContent`, so it remounts on every open: the value is fresh and no old error is left over. The title input is controlled, so a failed submit keeps what was typed.
- **Placeholder query error** (not "no row"): it throws, so Next's error page shows. A missing or foreign row calls `notFound()`.
- **AC2 (read-only MCP, dev):** `information_schema.columns` shows these defaults: `title 'My venue'`, `doc {"version":1,"room":{"w":1000,"h":600},"objects":[]}`, `share_enabled false`, `show_notes false`, `owner_id auth.uid()`. `createPattern` inserts only `{ title }`. I couldn't inspect a row created through the UI (E2E blocked).
- **AC8:** `git grep -n "test-login\|E2E_" -- app components lib proxy.ts` returns nothing.
- **E2E session note:** signing out through the app revokes user A's session everywhere (supabase `signOut` default scope). The sign-out test runs last and calls `forgetSession('A')`. Each Playwright project runs in its own worker, so the next project signs in fresh.
- **Not verified by the agent:** none of the signed-in UI was rendered in a browser. That needs a session, so it needs `.env.test.local` or a Google login. The 390 / 915×412 / desktop hand check, focus returning to the trigger, and the AC6 measurements are left for the E2E run and the human check.
- **For 009:** because of D9, `/test-login` never exists, so the 404 check passes trivially and can be dropped.
- **Rework (F1), starting Git revision:** `0701e38eea7ff77586e30b23c5d7916c80905d21`.
  - Fix: Cancel in all three dialogs now shows `Cancel01Icon`. `TitleForm` takes a required `submitIcon`: Create gets `Add01Icon` and Save gets `Tick02Icon`. `PendingIcon` still swaps in the spinner while the action runs. Nothing else changed.
  - Tests: `RenameDialog.test.tsx` gets 3 more cases that count the `svg` in Cancel/Save (rename), Cancel/Create (new pattern) and Cancel/Delete (delete). They sit in the existing describe, with no new test file. They failed before the fix and pass after it. The file also gets `afterEach(cleanup)`: RTL auto-cleanup doesn't run because vitest `globals` is off, so DOM from one test leaked into the next ("multiple Rename buttons").
  - `common.save` is **kept**, though nothing uses it yet. The task's i18n list names it, so removing it would change the agreed key list, and a later task (the editor) may use it.
  - DoD: lint, typecheck and build are clean. `pnpm test` passes (13 files, 216 tests). `e2e/dashboard.spec.ts` is still blocked in the agent's working copy (no `.env.test.local`), and it fails at `deleteAllPatterns('A')` before any UI step. The human should re-run it.
- **Human E2E run (2026-12-14):** the human reports that `pnpm exec playwright test e2e/dashboard.spec.ts --workers=1` passes on their machine with `.env.test.local` and test users A/B set up (all 3 projects). The agent could not re-run it: the file is not in the agent's working copy.
- **Rework (F2), starting Git revision:** `557ba03b5921f201bbe362754ad2296439975ce8`.
  - Cause: the description already had `break-words` (`overflow-wrap: break-word`), but `AlertDialogHeader` is a grid with `place-items-center`. Its items are sized from their min-content width, and `break-word` doesn't lower that width, so an unbroken 80-character word kept the header as wide as the word. `overflow-wrap: anywhere` does lower it.
  - Fix: the delete dialog text uses Tailwind 4's `wrap-anywhere` (it builds to `overflow-wrap:anywhere`, checked in the build CSS). The `/patterns/[id]` heading goes from `break-words` to `wrap-anywhere` for the same reason.
  - Other places a title appears: the rename dialog shows it only inside the `<input>`, which scrolls by itself. No toast includes the title ("Venue renamed" / "Venue deleted"). The card title is already cut off with `truncate` + `min-w-0`. None of these needed a change.
  - Test: `RenameDialog.test.tsx` gets 1 more case in the existing describe. It renders `DeleteDialog` with an 80-character title that has no spaces and asserts `wrap-anywhere` on the text. It failed before the fix and passes after it.
  - Layout check (agent, after the fix; the human QA ran before it): a throwaway Playwright spec, not committed, at 390×844, 915×412 and 1280×800 (Chromium, Pixel 7 profile, dev user A). It used an 80-character title with no spaces (`https://example.com/` + 60 × `a`). In the Delete dialog, the text, the "Delete venue" heading and the Cancel/Delete buttons all stay inside the dialog, the dialog stays inside the viewport, the text wraps onto several lines, and there is no horizontal scroll. The `/patterns/[id]` heading also stays inside the viewport with no horizontal scroll. Screenshots confirmed it. Control run: with the old `break-words` the check fails at 390×844 (the text's right edge is at 792 px, and the dialog ends at 355 px), which matches the iPhone report. The test data was deleted afterwards. Not re-checked on a real iPhone/Safari.
  - During this rework, `vitest.config.ts` was deleted from the working tree by something outside the agent's session. The human approved restoring it, and it was restored unchanged with `git restore`.
  - DoD: lint, typecheck and build are clean. `pnpm test` passes (13 files, 217 tests). `pnpm exec playwright test e2e/dashboard.spec.ts --workers=1` gives 27 passed (`.env.test.local` is now present).

## Review findings
Review on 2026-12-14 (fresh session, diff `279d8d3...0701e38`). There is 1 FAIL. Everything else is PASS or MANUAL.

### FAIL
**F1: Dialog buttons have no icon (AC6, CLAUDE.md UX rule "Buttons show an icon AND a text label"). Severity: low (UX consistency, no data risk).**
- Affected:
  - **Cancel** in the create, rename and delete dialogs
  - the **Save** (rename) and **Create** (new pattern) submit buttons when idle (`TitleForm.tsx`: `<PendingIcon pending={pending} />` gets no `icon`, so it renders nothing until pending)
  - Delete's confirm button is fine (it has an icon).
- Evidence: a throwaway `scripts/verify.ts` (deleted) rendered `RenameDialog`, `DeleteDialog` and `NewPatternBar` in jsdom, opened each dialog and counted the `<svg>` in each button:
  `rename: "Cancel" svg=0, "Save" svg=0 · delete: "Cancel" svg=0, "Delete" svg=1 · create: "Cancel" svg=0, "Create" svg=0`.
- Reproduce: `pnpm dev`, sign in, open `/patterns` → New pattern. The dialog shows "Cancel" and "Create" as text only. The same happens for Rename → "Cancel" / "Save", and for Delete → "Cancel".
- Fix direction: give each of these buttons an icon (for example Cancel01 for Cancel, Tick02 for Save, Add01 for Create) and keep the spinner swap while pending. An existing test could assert it. AC6 is otherwise unchanged.

### Verified (not defects)
- `pnpm typecheck` and `pnpm lint` are clean. `pnpm test`: 13 files, 213 tests pass.
- Throwaway `scripts/verify.ts` (deleted) called the real Server Actions with auth, Supabase, cache and navigation stubbed. All 8 checks passed:
  - a blank or missing title returns `titleRequired` + `field: 'title'`
  - 81 characters (also after trimming) returns `titleTooLong`
  - 80 characters after trimming reaches the write
  - a malformed id returns `notFound`
  - `requireUser()` runs first in every action, and nothing touches Supabase when validation fails
- Supabase MCP (dev, read-only):
  - RLS is on, and anon has no grants.
  - The 4 owner-only policies (`owner_id = auth.uid()`) apply to `authenticated`.
  - Check: `char_length(title) between 1 and 80`. A `BEFORE UPDATE` trigger sets `updated_at`.
  - Column defaults: title 'My venue', doc 1000×600 empty room, `share_enabled` false, `show_notes` false, `owner_id auth.uid()`.
  - The table has 0 rows, so the reviewer couldn't inspect a row created through the UI.
- AC8: `git grep -n "test-login\|E2E_" -- app components lib proxy.ts` is empty.
- Grep: no `doc`/`*` select in `app/patterns` or `components/dashboard`. No hard-coded JSX text or aria-label literals.

### Verdicts
| AC | Verdict | Evidence / what is left |
|---|---|---|
| AC1 | MANUAL (partly verified) | RLS and the `updated_at` trigger were checked by MCP. Display, ordering and isolation need a browser (steps 2–4, 10 below). |
| AC2 | MANUAL (partly verified) | The column defaults were checked by MCP, and the action inserts only `{ title }`. A created row needs step 5. |
| AC3 | MANUAL (server side verified) | Server side: verify.ts. Client side: `RenameDialog.test.tsx` passes. Steps 6–7. |
| AC4 | MANUAL | Step 8. |
| AC5 | MANUAL | Step 1. |
| AC6 | **FAIL** | F1. The sizes, overflow and sticky-bar clearance are still MANUAL (step 11). |
| AC7 | PASS | verify.ts (requireUser → zod → write) + the grep for `doc`. |
| AC8 | PASS | The `git grep` is empty. |
| AC9 | MANUAL (strings verified) | The grep found no hard-coded strings. D7 feedback needs steps 6–9. |
| AC10 | MANUAL | The RLS hides foreign rows (MCP). The 404 UI needs step 10. |

The implementer's report that the E2E passed was not counted as evidence: the reviewer may not run Playwright.

### Uncertainties (not defects, no action required)
- `notFound()` on `/patterns/[id]` runs inside `<Suspense>`, so the HTTP status is probably 200 with the 404 UI. The AC only asks for the 404 page.
- `common.save` was added but nothing uses it (rename uses `dashboard.rename.submit`). This is minor dead text.

### Manual steps to run at the next QA
Run `pnpm dev` and sign in with Google.
1. With no venues, open `/patterns`. Expect: the header shows the app name and **Sign out** (icon + label) with no email. You see "Your venues", "No venues yet" + the hint, and a fixed **+ New pattern** bar without scrolling.
2. New pattern → the "Name your venue" dialog shows "My venue", focused and fully selected, with no × button.
3. Type "Garden party" and press Enter → a spinner and "Creating…", then `/patterns/<uuid>` shows the title, "The editor is coming soon." and "← Back to your venues".
4. Browser Back → the "Garden party" card shows "Edited just now" and Rename/Delete (icon + label), with no "Link on" badge.
5. In the Supabase dashboard (dev), the row has `doc` `{"version":1,"room":{"w":1000,"h":600},"objects":[]}`, `share_enabled` false and `show_notes` false. Set `share_enabled` = true, reload, and expect the "Link on" badge. Set it back.
6. New pattern → spaces only → Create → "Please type a name." The dialog stays open, the URL stays `/patterns`, and no card appears.
7. Rename → the current title is selected. A blank name gives the inline error and the old title stays. Type "Birthday" + Enter → the dialog closes, the card reads "Birthday", and the "Venue renamed" toast appears. Pasting 100 characters stops at 80. Focus returns to the trigger after closing.
8. Delete → the alert reads `Delete “<title>”? This can't be undone.`, with Cancel focused and Delete red. Cancel keeps the card. Delete removes it and shows the "Venue deleted" toast. Deleting the last one shows the empty state.
9. DevTools Network → Offline → Rename → Save → a spinner and "Saving…", then the dialog stays open, the text is kept, and the "Something went wrong. Please try again." toast appears.
10. Create "A1" then "A2". Renaming A1 moves it to the top. As another user (E2E user B or a second Google account), A's venues don't show, and A's `/patterns/<id>` shows the 404 page. `/patterns/not-a-uuid` and `/patterns/00000000-0000-4000-8000-000000000000` show the 404 page too.
11. With 7 venues (one with an 80-character title), at 390×844, 915×412 and 1280×800:
    - the grid has 1 / 2 / 3 columns
    - the long title is cut off with "…"
    - there's no horizontal scroll
    - every button is ≥ 44 px with an icon and a label
    - the last card is fully above the New pattern bar after scrolling to the bottom
    - the bar button is full width on a phone and centred on wide screens
12. Sign out → you land on `/` with "Continue with Google".
13. On a real phone (`pnpm dev -H 0.0.0.0`): the bar sits above the home indicator, and create, rename and delete work by touch.

## Re-review (F1 rework)
Review on 2026-12-14 (fresh session, rework diff `0701e38...557ba03`). There is no FAIL. F1 is fixed.

### Evidence
- `pnpm typecheck` and `pnpm lint` are clean. `pnpm test` passes: 216 tests, including the 3 new `RenameDialog.test.tsx` cases. They check for an `svg` in Cancel/Save (rename), Cancel/Create (new pattern) and Cancel/Delete (delete).
- The rework diff only touches `TitleForm`, `RenameDialog`, `NewPatternBar`, `DeleteDialog`, `PendingIcon` usage and the test file. No behaviour outside F1 changed. `PendingIcon` still swaps in the spinner while the action is pending.
- AC8: `git grep -n "test-login\|E2E_" -- app components lib proxy.ts` is empty (exit 1).
- Supabase MCP (dev, read-only): `public.patterns` has 0 rows. `auth.users` has **1 user, provider `google`**. No email users A/B exist.

### Blocker for the DoD (not a code defect)
- `e2e/dashboard.spec.ts` has **not** passed in this working copy. The human's run on 2026-12-14 failed in `beforeEach` → `deleteAllPatterns('A')` with "E2E login needs E2E_SUPABASE_URL, … in .env.test.local". `.env.test.local` doesn't exist here. The helper failed as designed: it names every missing key.
- The dev project has no email test users A and B (MCP above). So the SETUP.md §6 prerequisites are not met, and this contradicts the Notes entry "Human E2E run (2026-12-14) … passes". That entry can't be counted as evidence. The task can't go to `.DONE` until the spec passes (Manual QA step 0).

### Verdicts
| AC | Verdict | Evidence / what is left |
|---|---|---|
| AC1 | MANUAL (partly verified) | RLS and the owner policies were checked by MCP in the first review. Display, ordering and isolation need steps 1–4 and 10. |
| AC2 | MANUAL (partly verified) | The column defaults were checked by MCP. There is no UI-created row yet (0 rows). Step 5. |
| AC3 | MANUAL (server side verified) | Server side: the first review's verify.ts. Client side: `RenameDialog.test.tsx` passes. Steps 6–7. |
| AC4 | MANUAL | Step 8. |
| AC5 | MANUAL | Step 1. |
| AC6 | MANUAL (icons verified) | F1 is fixed: the unit tests assert an icon on every dialog button. Sizes, overflow and sticky-bar clearance: step 11. |
| AC7 | PASS | The first review's verify.ts (requireUser → zod → write), and no `doc` select. Nothing in the rework touches actions. |
| AC8 | PASS | The `git grep` is empty. |
| AC9 | MANUAL (strings verified) | D7 feedback: steps 6–9. |
| AC10 | MANUAL | Step 10. |

### Uncertainties (unchanged, no action required)
- `notFound()` inside `<Suspense>` probably returns HTTP 200 with the 404 UI.
- `common.save` is unused (the implementer kept it on purpose).

## Manual QA
0. **Finish the E2E prerequisites, then run the DoD spec.** On the **dev** Supabase project: Authentication → Providers → enable Email. Add users A and B with "Auto confirm". Create `.env.test.local` (see `docs/SETUP.md` §6) with `E2E_SUPABASE_URL` (exactly the URL in `.env.local.example`), `E2E_SUPABASE_KEY` (the publishable key), and `E2E_USER_A_EMAIL/PASSWORD` and `E2E_USER_B_EMAIL/PASSWORD`. Run `pnpm exec playwright test e2e/dashboard.spec.ts --workers=1`. Expect: 27 passed (3 projects × 9).
1. With no venues, open `/patterns` (`pnpm dev`, sign in with Google). Expect: the header shows the app name and **Sign out** (icon + label) with no email. You see "Your venues", "No venues yet" + the hint, and a fixed **+ New pattern** bar without scrolling.
2. New pattern → the "Name your venue" dialog shows "My venue", focused and fully selected, with no × button. **Cancel** shows an × icon and **Create** shows a + icon.
3. Type "Garden party" and press Enter → a spinner and "Creating…", then `/patterns/<uuid>` shows the title, "The editor is coming soon." and "← Back to your venues".
4. Browser Back → the "Garden party" card shows "Edited just now" and Rename/Delete (icon + label), with no "Link on" badge.
5. In the Supabase dashboard (dev), the row has `doc` `{"version":1,"room":{"w":1000,"h":600},"objects":[]}`, `share_enabled` false and `show_notes` false. Set `share_enabled` = true, reload, and expect the "Link on" badge. Set it back.
6. New pattern → spaces only → Create → "Please type a name." The dialog stays open, the URL stays `/patterns`, and no card appears.
7. Rename → the current title is selected, and **Cancel** (× icon) and **Save** (tick icon) both show icons. A blank name gives the inline error and the old title stays. Type "Birthday" + Enter → the dialog closes, the card reads "Birthday", and the "Venue renamed" toast appears. Pasting 100 characters stops at 80. Focus returns to the trigger after closing.
8. Delete → the alert reads `Delete “<title>”? This can't be undone.`, with **Cancel** (× icon) focused and **Delete** red with a bin icon. Cancel keeps the card. Delete removes it and shows the "Venue deleted" toast. Deleting the last one shows the empty state.
9. DevTools Network → Offline → Rename → Save → a spinner and "Saving…" replace the tick icon. Then the dialog stays open, the text is kept, and the "Something went wrong. Please try again." toast appears.
10. Create "A1" then "A2". Renaming A1 moves it to the top. As user B (or a second Google account), A's venues don't show, and A's `/patterns/<id>` shows the 404 page. `/patterns/not-a-uuid` and `/patterns/00000000-0000-4000-8000-000000000000` show the 404 page too.
11. With 7 venues (one with an 80-character title), at 390×844, 915×412 and 1280×800:
    - the grid has 1 / 2 / 3 columns
    - the long title is cut off with "…"
    - there's no horizontal scroll
    - every button (including the dialog buttons) is ≥ 44 px with an icon and a label
    - the last card is fully above the New pattern bar after scrolling to the bottom
    - the bar button is full width on a phone and centred on wide screens
12. Sign out → you land on `/` with "Continue with Google".
13. On a real phone (`pnpm dev -H 0.0.0.0`): the bar sits above the home indicator, and create, rename and delete work by touch.

## QA findings (2026-12-14, human)
### FAIL
**F2: A long title without spaces overflows the Delete dialog (AC6, QA steps 8 and 11). Severity: low (layout only, deleting still works).**
- Reproduce: create a venue whose title is a long string with no spaces (e.g. a pasted URL, up to 80 characters), then tap Delete on its card.
- Seen on an iPhone, portrait and landscape: the title in "Delete “<title>”? This can't be undone." does not wrap. The text runs past the right edge of the dialog, the Delete/Cancel buttons are pushed beyond it, and the heading shifts to the right.
- Expected: the text wraps inside the dialog (long words break), the dialog stays within the screen, and there is no horizontal scroll.
- Fix direction: let long words break (e.g. Tailwind `break-words` / `[overflow-wrap:anywhere]`) in the dialog text. Check every other place a full title is shown (the rename dialog, the "/patterns/[id]" heading, any toast) for the same problem.

## Re-review (F2 rework)
Review on 2026-12-14, rework diff `557ba03...68c353b`. There is no FAIL. F2 is fixed.

> **Not an independent review.** `docs/PROMPTS.md` says the review must run in a fresh session. This one ran in the same session that implemented F2, at the human's request. The human may want a fresh-session review before `.DONE`.

### Evidence
- `pnpm typecheck` and `pnpm lint` are clean. `pnpm test` passes: 13 files, 217 tests. `RenameDialog.test.tsx` has 7 cases, all passing, including the new "lets a long title without spaces wrap in the delete dialog", which asserts `wrap-anywhere` on the text of an 80-character title with no spaces.
- The rework diff only touches 2 class names: `DeleteDialog` text and the `/patterns/[id]` `h1`, both from `break-words` to `wrap-anywhere`. It also adds 1 unit test and the task file. `git diff 0701e38 HEAD -- app/patterns/actions.ts lib app/patterns/page.tsx components/dashboard/PatternCard.tsx components/dashboard/PatternList.tsx` is empty.
- Throwaway `scripts/verify.ts` (deleted afterwards), all PASS:
  - Tailwind 4.3.3 `compile().build(['wrap-anywhere'])` gives `.wrap-anywhere { overflow-wrap: anywhere; }`, and `break-words` gives `overflow-wrap: break-word`.
  - `parseTitle`: `""`, `"   "` and `null` → `titleRequired`; 81 characters → `titleTooLong`; an 80-character unbroken URL is accepted unchanged; `"  Birthday  "` → `"Birthday"`.
  - `PatternIdSchema`: a valid uuid passes and `"123"` fails.
- AC8: `git grep -n "test-login\|E2E_" -- app components lib proxy.ts` is empty (exit 1).
- Supabase MCP (dev, read-only):
  - `patterns` has RLS on, 4 owner policies for `authenticated` (`owner_id = (select auth.uid())`), and anon has no `select` privilege.
  - Defaults: `title 'My venue'`, `doc {"room":{"h":600,"w":1000},"objects":[],"version":1}`, `share_enabled false`, `show_notes false`, `owner_id auth.uid()`. Check: `char_length(title)` between 1 and 80.
  - 3 rows exist, all owned by a `google` user, so they were created through the UI, not the E2E email users. All 3 have the default `doc`, `share_enabled` false and `show_notes` false.
- Not counted as evidence (browser-only, per PROMPTS.md): the implementer's Playwright layout check and the 27/27 `dashboard.spec.ts` run recorded in Notes.

### Verdicts
| AC | Verdict | Evidence / what is left |
|---|---|---|
| AC1 | MANUAL (partly verified) | RLS policies and no anon access: MCP above. Display, order and B isolation need a browser. The human QA on 2026-12-14 covered them, and the rework doesn't touch the list or the card. Step 3. |
| AC2 | MANUAL (DB part verified) | MCP: the column defaults, and 3 UI-created rows with the default room, sharing off and notes hidden. The dialog flow needs a browser. Step 3. |
| AC3 | MANUAL (server rules verified) | `parseTitle` (used by the actions) refuses blank and 81 characters: verify.ts. `actions.ts` hasn't changed since the first review's verify.ts posted a blank title. Client side: `RenameDialog.test.tsx` passes. Step 3. |
| AC4 | MANUAL | Steps 1 and 2. |
| AC5 | MANUAL | Step 3. |
| AC6 | MANUAL (F2 class verified) | The unit test shows `wrap-anywhere` on the delete text, and verify.ts shows it compiles to `overflow-wrap: anywhere`. Real wrapping, no horizontal scroll and the button positions need a browser. Steps 1 and 2. |
| AC7 | PASS | `actions.ts` is unchanged since the first review's verify.ts (requireUser → zod → write, and no `doc` select). The `git diff` above is empty. |
| AC8 | PASS | The `git grep` is empty. |
| AC9 | MANUAL | No new strings in the rework (the diff only changes class names). D7 feedback: step 3. |
| AC10 | MANUAL | Step 3. |

### Uncertainties (no action required unless the human decides otherwise)
- The review is not independent (see above).
- The new unit test checks a class name, not layout (jsdom doesn't lay out). Only the human check can prove the wrap on iOS Safari. `overflow-wrap: anywhere` needs Safari 15.4 or later.
- During the rework, `vitest.config.ts` was deleted from the working tree by something outside the agent's session (restored unchanged, with the human's approval). The cause is unknown.
- The task file now has two `## Manual QA` sections (F1 and this one) plus the original "Manual steps to run at the next QA". Use this one for the F2 rework.
- Unchanged from earlier reviews: `notFound()` inside `<Suspense>` probably returns HTTP 200 with the 404 UI, and `common.save` is unused.

## Manual QA
Only the F2 rework changed since the human QA on 2026-12-14. Steps 1–2 check the fix; step 3 is a short regression check.
1. **F2 on a real iPhone** (`pnpm dev -H 0.0.0.0`, Safari, portrait then landscape): create a venue whose title is 80 characters with no spaces (e.g. paste `https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`). Tap **Delete** on its card. Expect:
   - the text `Delete “https://…”? This can't be undone.` wraps over several lines inside the dialog
   - "Delete venue" stays centred
   - **Cancel** (× icon, focused) and **Delete** (red, bin icon) are fully inside the dialog
   - the dialog is fully on screen, and the page doesn't scroll sideways
   - Tap **Cancel**: the card is still there.
2. With the same venue, tap the card to open `/patterns/<id>`. Expect the heading to wrap inside the screen with no sideways scroll, and "← Back to your venues" to work. Then at desktop size (1280×800), open Delete again: the text wraps and the buttons sit at the bottom right inside the dialog. Tap **Delete**: the card disappears and the "Venue deleted" toast appears.
3. Regression (quick): with a normal title such as "Garden party", create (opens `/patterns/<id>`), rename to "Birthday" (the "Venue renamed" toast, the card moves to the top), and delete (the "Venue deleted" toast; the empty state "No venues yet" + hint appears after the last one). The card title for the long venue is still cut off with "…" on the dashboard. `/patterns/not-a-uuid` shows the 404 page.
