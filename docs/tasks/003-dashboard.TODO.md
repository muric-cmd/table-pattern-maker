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
- **Human E2E run (2026-12-14):** the human reports that `pnpm exec playwright test e2e/dashboard.spec.ts --workers=1` passes on their machine with `.env.test.local` and test users A/B set up (all 3 projects). The agent could not re-run it: the file is not in the agent's working copy.
