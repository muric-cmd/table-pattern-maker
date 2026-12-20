# 006: Editor page + autosave

**Goal:** The real editor route `/patterns/[id]` loads the creator's pattern from Supabase, autosaves every change, shows the save status, lets the creator rename the venue from the header, and offers the creator's export (with notes).
**Depends on:** 003, 004, 005, 008 (all `.DONE.md`) · **Parallel with:** — · **Blocks:** 007 · **PRD refs:** FR-05 (rename, editor entry point), FR-15, FR-21 (creator side), NFR-02, NFR-06, §6, §8

## User journey
1. On the dashboard the creator taps a venue card. `/patterns/<id>` opens: a "Loading…" line, then the header and the canvas with everything they drew before.
2. The header says **Saved ✓**. They add a table, drag it, type guests. About 1 s after each change it says **Saving…**, then **Saved ✓** again. Nothing saves while a finger is still dragging.
3. The signal drops. The header keeps saying **Saving…** while the app quietly retries. If that doesn't help, it says **Not saved** in red with a **Retry** button, and one toast explains. When the connection comes back, it saves by itself, or they tap **Retry**.
4. They tap the title (pencil icon) to rename the venue. The same dialog as on the dashboard opens; the header shows the new name.
5. They tap **Export** and download the PDF or Excel guest list, with notes, of exactly what is on screen.
6. They tap **← Back**. If a change isn't saved yet, the app saves it first, then goes to the dashboard, which shows the new name and "Edited just now".

## Read first
- `docs/PRD.md` §4 (FR-05, FR-15, FR-21), §5 (NFR-02, NFR-06), §6, §8
- `docs/tasks/003-dashboard.DONE.md` (placeholder page, `RenameDialog`, `TitleForm`, `runAction`), `004-canvas-editor.DONE.md` Notes (Editor needs a definite-height parent; `onChange` fires on commits only), `005-table-guests-sheet.DONE.md` Notes (no no-op commits; one sheet close = one `onChange`), `008-export.DONE.md` (`ExportButton` props)
- `app/patterns/[id]/page.tsx` (the 003 placeholder you replace), `app/patterns/actions.ts`, `lib/auth/requireUser.ts`, `components/dev/DevEditorPlayground.tsx`, `e2e/helpers/*`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/not-found.md`
- `node_modules/next/dist/docs/app/guides/server-actions.md` (**sequential dispatch** and **"A single response carries data and UI"**: both shape this task)
- `node_modules/next/dist/docs/app/getting-started/mutating-data.md`

## Decisions (planning Q&A, 2026-12-16)
| # | Question | Decision |
|---|---|---|
| D1 | Failed save | **Auto-retry, then Retry.** Retry quietly after 2 s, 5 s and 10 s, and again whenever the browser fires `online`. Only after the last retry fails: "Not saved – Retry" and **one** toast. |
| D2 | Saved state | **Always "Saved ✓"** when nothing is pending, including right after the page opens. |
| D3 | Back button | **Save first, then leave.** Back flushes the pending save, waits, and navigates on success. On failure it stays on the page in the error state. |
| D4 | Signed out | **Explain and keep editing.** "Not saved – Retry" plus the toast "You were signed out. Sign in again in a new tab, then tap Retry." No redirect; nothing on screen is lost. |
| D5 | Two tabs/devices | **Last save wins** (PRD A3). No conflict detection. |
| D6 | Corrupt stored doc | **Error page, no editor.** "This venue couldn't be opened." with a Back button. Log server-side. Nothing is overwritten. (Replaces the old "fall back to `emptyDoc()`", which would wipe the stored data on the first edit.) |
| D7 | Header layout | **Two rows on a narrow phone, one row when wide.** Portrait phone: row 1 = Back + title, row 2 = save status + Export. Landscape (915×412) and desktop: one row. |
| D8 | Share before 007 | **No Share button in 006.** 007 adds the button and its dialog together. |
| D9 | Not found | **Friendly route not-found page**: "This venue doesn't exist or isn't yours." + "Back to your venues". The same text for a missing id, someone else's id and a malformed id, so it never reveals whether a venue exists. |
| D10 | Title | **Tap to rename.** The header title is a button (title text + pencil icon) that opens the 003 rename dialog. |
| D11 | Slow save | **15 s timeout.** A save that hasn't answered after 15 s counts as failed and enters the D1 retry path. |
| D12 | E2E hooks | **Dev-only hooks.** The real editor page exposes `window.__konva` and the hidden `doc-json` block only when `NODE_ENV !== 'production'`, so the existing helpers work. Persistence is also checked by reading the row from the database. |

## Included behavior
**Page `/patterns/[id]`** (Server Component, replaces the 003 placeholder)
- Keeps the 003 structure for Cache Components: the data part renders inside `<Suspense fallback={t('common.loading')}>`.
- `const { id } = await params`. A malformed uuid (`PatternIdSchema`) → `notFound()`. Then `requireUser()`. Then select `id, title, doc` by id through the server client (RLS). No row → `notFound()`.
  `share_enabled`, `share_token` and `show_notes` are **not** selected; 007 adds what it needs.
- `PatternDocSchema.safeParse(doc)`. On failure: render `PatternLoadError` (D6) and `console.error` the pattern id plus the zod issue **paths** only, never values (they can contain guest names). A database error renders the same component.
- On success: `<EditorPage id title initialDoc />`.
- The page fills the screen (`h-dvh`, flex column, no page scroll). The header doesn't shrink; the `Editor` sits in `min-h-0 flex-1` (004 note).

**Not-found** `app/patterns/[id]/not-found.tsx`: "This venue doesn't exist or isn't yours." and a "Back to your venues" link-button (icon + text, ≥ 44 px) to `/patterns`.

**Load error** `components/editor/PatternLoadError.tsx`: "This venue couldn't be opened. Please reload the page." and the same Back button. No editor, no autosave.

**`EditorPage`** (client) owns `doc` and `title` in state. The server props are **initial values only**: a later server re-render (see Architecture: rename and cookie refresh) must never replace the on-screen doc or title.
- Renders the header and `<Editor doc={doc} onChange={setDoc} />`.
- Calls `useAutosave(doc, (d) => saveDoc(id, d), { onError })`. `onError(reason)` shows the toast for that reason.

**Header** `components/editor/EditorHeader.tsx`
- **← Back** (`BackButton`): icon + "Back", ≥ 44 px. When the status is `saved`, it navigates to `/patterns` at once. Otherwise it calls `flush()`, shows a spinner and is disabled while it waits, then navigates if `flush()` resolves `true`, or re-enables and stays if it resolves `false` (D3).
- **Title button**: the title (truncated with an ellipsis, full title in `title` attribute) + pencil icon, ≥ 44 px. It opens the 003 `RenameDialog` (D10). On success the header title updates and the "Venue renamed" toast shows (as on the dashboard).
- **`SaveIndicator`** (`role="status"`, `aria-live="polite"`):
  - `saved` → check icon + "Saved" (muted text).
  - `pending` / `saving` → spinner + "Saving…" (also during the quiet retries of D1).
  - `error` → "Not saved" in destructive (red) text + a **Retry** button (icon + text, ≥ 44 px) that calls `retry()`.
- **Export**: `<ExportButton doc={doc} title={title} includeNotes />`, using the **current** on-screen doc and title, saved or not.
- Layout (D7): below the `sm` breakpoint (640 px), two rows: [Back][Title ✎] / [SaveIndicator ………][Export]. From `sm` up, one row: [Back][Title ✎ ……][SaveIndicator][Export]. The title takes the free space and truncates; nothing wraps or overflows at 360 px. 007 will add Share next to Export.

**`useAutosave(doc, save, options?)`** `lib/hooks/useAutosave.ts`
- `save(doc) => Promise<SaveResult>`; returns `{ status, retry, flush }`.
- `status: 'saved' | 'pending' | 'saving' | 'error'`. It starts as `saved` (D2); the initial doc never saves.
- **Debounce:** every new `doc` reference (re)starts a 1000 ms timer; when it fires, the latest doc is sent. Several quick edits → one save.
- **Serialized:** never two saves in flight from the hook. A change during a save marks the doc dirty, and exactly one follow-up save with the **latest** doc runs after the current one settles (after its debounce, if that hasn't elapsed yet).
- **Timeout (D11):** a save that hasn't settled after 15 000 ms counts as failed with reason `network`; its late result is ignored.
- **Auto-retry (D1):** a `network` or `server` failure waits 2000, 5000, then 10 000 ms (status `pending`) and re-sends the latest doc. After the third retry fails → `error`.
  `auth`, `invalid` and `notFound` go straight to `error` (retrying can't fix them).
- **One toast per failure streak:** `onError(reason)` is called when the hook enters `error`, and not again until a save succeeds.
- **Recovering from `error`:** `retry()` sends the latest doc now. The `online` event does the same (D1). A new edit also starts a normal debounced save. Each of these starts a fresh retry cycle.
- **`flush(): Promise<boolean>`** cancels the debounce and saves now if anything is unsaved, then resolves `true` once the latest doc is saved. Because the user is actively waiting, a failed flush skips the quiet retries: the hook goes straight to `error` (with `onError` per the streak rule) and `flush` resolves `false`. With nothing unsaved it resolves `true` at once.
- **`beforeunload`:** a handler is attached while the status is `pending`, `saving` or `error` (calls `event.preventDefault()`), and removed when `saved`.
- **`visibilitychange` → hidden:** calls `flush()` (result ignored).
- Delays are options with these defaults (`delay`, `retryDelays`, `timeout`), so the unit tests can use the same values with fake timers.

**`saveDoc(id, doc)`** `app/patterns/[id]/actions.ts` (`'use server'`)
- Returns `SaveResult = { ok: true } | { ok: false; reason: 'auth' | 'invalid' | 'notFound' | 'server' }` (the client adds `network` for thrown errors and timeouts). Never throws for expected failures.
- `supabase.auth.getUser()` directly. No user → `{ ok:false, reason:'auth' }`. **Do not** use `requireUser()` here: its `redirect('/')` would navigate away and lose the on-screen edits (D4).
- `PatternIdSchema.safeParse(id)` fails → `notFound`. `PatternDocSchema.safeParse(doc)` fails (e.g. 301 objects) → `invalid`, with **no** database call.
- `update patterns set doc = <parsed doc> where id = <id>` + `.select('id')`. A database error (including the 500 KB check) → `server`. 0 rows → `notFound` (deleted elsewhere, or not yours).
- **No** `revalidatePath`/`refresh` (see Architecture). Returns `{ ok: true }`. (The old spec's `updatedAt` is dropped: nothing uses it under D2/D5.)

**Toasts** (via `onError`): `auth` → "You were signed out. Sign in again in a new tab, then tap Retry." · `notFound` → "This venue no longer exists." · `network` / `server` / `invalid` → "Couldn't save your changes. Check your connection and tap Retry."

**Rename from the header** (D10): reuse `RenameDialog` + `TitleForm` + `renamePattern` from 003. Minimal changes, listed under Files:
- `TitleForm`'s `onSuccess` receives the saved (trimmed) title: `onSuccess(title: string)`. The create dialog ignores it.
- `RenameDialog` gets an optional `onRenamed?(title)` and a `variant?: 'card' | 'header'` that picks the trigger: the existing "Rename" button (default, dashboard unchanged) or the header title button.

**Dev-only test hooks** (D12): move the `window.__konva` effect and the hidden `<pre data-testid="doc-json">` from `DevEditorPlayground` into `components/dev/DevTestHooks.tsx` (`{ doc }`). It renders nothing and sets nothing when `process.env.NODE_ENV === 'production'`. Both the playground and `EditorPage` mount it.

## Excluded behavior (Out of scope)
Share button and dialog (007, D8) · conflict detection, locking or merging (D5) · version history · offline queueing or local drafts (`localStorage`) · `sendBeacon`/`keepalive` saves on tab close · showing the last-saved time · deleting the venue from the editor · a per-venue browser tab `<title>` · undo/redo (101) · Serbian strings (102) · changing the 1 s delay · removing `/dev/editor` or its debug fill (009) · anything in PRD §3.3.

## Architecture & design
- **Server Actions, not a Route Handler** (CLAUDE.md: server-side writes use Server Actions). Consequence from the Next 16 docs: the client dispatches Server Actions **one at a time**, and a running action can't be aborted. So the 15 s timeout (D11) only changes what the *hook* believes: a hung request still occupies Next's queue, and the next attempt waits behind it. That is acceptable: ordering stays correct (the older doc always lands before the newer one, so last-write-wins still writes the latest doc), and the UI never spins forever. Record in Notes whether a hung save also delays the Back navigation.
- **No revalidation in `saveDoc`.** Per the docs, `revalidatePath`/`refresh` in an action re-renders the **current route** in the same response, which would re-run the editor's Server Component on every autosave. The dashboard is dynamic and re-fetches on navigation; verify that Back shows the new "Edited" time (AC). If it doesn't, record it in Notes and ask before changing the approach.
- **Server re-renders must not reset the editor.** Two things *will* re-render `/patterns/[id]` while the editor is open: `renamePattern` (it calls `revalidatePath('/patterns')`), and a Supabase auth-cookie refresh inside any action (setting cookies re-renders the current page). `EditorPage` keeps its state (same tree position, no `key` from props) and reads `initialDoc`/`title` only on mount. Test it (AC 12).
- **The hook is UI-agnostic.** It knows nothing about toasts or i18n; `EditorPage` maps `onError(reason)` → `toast.error(t(...))`. The editor rules stay in `lib/pattern/*`; this task adds no placement/limit logic. The server validates with the same `PatternDocSchema` as everything else (NFR-06).
- **Change detection is by reference.** 004/005 guarantee `onChange` only fires on real commits, never mid-drag and never for no-ops, so every new `doc` reference is worth saving. No deep comparison.
- **Privacy in logs:** only the pattern id and zod issue paths are logged; no doc values.
- **No new dependencies.** Spinner/check/alert icons come from `@hugeicons/core-free-icons`; the toast is the existing Sonner `Toaster`.

## Files
**Code**
- `app/patterns/[id]/page.tsx` (replace the placeholder)
- `app/patterns/[id]/not-found.tsx` (new)
- `app/patterns/[id]/actions.ts` (new: `saveDoc`, `SaveResult`) + `actions.test.ts`
- `components/editor/EditorPage.tsx` (new, client)
- `components/editor/EditorHeader.tsx`, `BackButton.tsx`, `SaveIndicator.tsx` (+ `SaveIndicator.test.tsx`), `PatternLoadError.tsx` (new)
- `lib/hooks/useAutosave.ts` + `useAutosave.test.ts` (new)
- `components/dev/DevTestHooks.tsx` (new) and `components/dev/DevEditorPlayground.tsx` (use it; no behavior change)
- `components/dashboard/RenameDialog.tsx`, `components/dashboard/TitleForm.tsx` (minimal changes above; owned by 003, listed here on purpose) + keep `RenameDialog.test.tsx` green, add a case for `onRenamed`
- `lib/i18n/en.ts`: remove `placeholder.editorSoon` and `placeholder.back`; add:
  - `editor.page.back` "Back"
  - `editor.page.rename` "Rename {title}" (accessible name of the title button)
  - `editor.page.notFound` "This venue doesn't exist or isn't yours."
  - `editor.page.loadError` "This venue couldn't be opened. Please reload the page."
  - `editor.page.backToVenues` "Back to your venues"
  - `save.saved` "Saved", `save.saving` "Saving…", `save.notSaved` "Not saved", `save.retry` "Retry"
  - `save.failed` "Couldn't save your changes. Check your connection and tap Retry."
  - `save.signedOut` "You were signed out. Sign in again in a new tab, then tap Retry."
  - `save.gone` "This venue no longer exists."
- `e2e/autosave.spec.ts` (new)

**Docs** (wording only)
- `docs/PRD.md`: FR-05 adds "Rename is also available from the editor header." FR-15 adds the quiet auto-retry (2/5/10 s and on reconnect), the 15 s timeout, "Back saves first", and the signed-out message. §11 adds **Q36** "Editor: auto-retry saves, rename from header, no Share stub (2026-12-16)". Version 1.2.
- `docs/tasks/007-sharing-viewer.TODO.md`: "wire the Share button" becomes "add the Share button to the editor header, next to Export (006 leaves no stub)". The header layout is in 006 D7.

## Tests to write first
**`lib/hooks/useAutosave.test.ts`** (Vitest, fake timers, `renderHook`, a controllable fake `save`)
1. The initial doc never saves; status starts `saved`.
2. Three changes 300 ms apart → exactly one save, 1000 ms after the last, with the last doc. Status `pending` → `saving` → `saved`.
3. A change during a save → no second call while the first is in flight; exactly one follow-up call with the latest doc once it settles.
4. `{ ok:false, reason:'server' }` → retries at +2 s, +5 s, +10 s (status `pending` between them); after the third failure → `error`, `onError('server')` called **once**.
5. `auth` / `invalid` / `notFound` → `error` at once, no retries, `onError` with that reason.
6. A save that never resolves → after 15 s it counts as `network` and enters the retry path; its late resolution changes nothing.
7. From `error`: `retry()` → saves the latest doc → `saved`. A second failure streak after a success calls `onError` again; failures inside one streak don't.
8. From `error`: a `window` `online` event triggers a save.
9. `flush()` with a pending change saves immediately (no 1 s wait) and resolves `true`; on failure it resolves `false`, status `error`, no quiet retries. With nothing unsaved it resolves `true` without calling `save`.
10. `beforeunload` is prevented while `pending`/`saving`/`error` and not while `saved` (dispatch a cancelable event, check `defaultPrevented`).
11. `visibilitychange` with `document.visibilityState = 'hidden'` saves immediately.

**`app/patterns/[id]/actions.test.ts`** (mock `@/lib/supabase/server`)
- No user → `auth`, no update call. Malformed id → `notFound`. A doc with 301 objects (and a doc with an unknown key) → `invalid`, no update call. Update returns 0 rows → `notFound`. Update error → `server`. Valid → `{ ok: true }` and the update received the parsed doc and `.eq('id', id)`.

**`components/editor/SaveIndicator.test.tsx`**: each status renders its text; only `error` shows Retry and clicking it calls `retry`; the element has `role="status"`.

**`components/dashboard/RenameDialog.test.tsx`**: add: on success, `onRenamed` receives the trimmed new title. Existing cases stay green.

**`e2e/autosave.spec.ts`** (mobile + mobile-landscape + desktop projects; `loginAs(page, 'A')`; create the pattern with `createPatternAs`; use the `e2e/helpers/canvas.ts` helpers; delete only the patterns this spec created)
1. **Persist:** open the pattern → "Saved" visible → add 2 round tables, open one and add guest "Ana" with note "vegetarian" → wait for "Saved" → reload → `readDoc` has 2 tables and Ana; the row read through `sessionFor('A')` has the same doc.
2. **No mid-drag save:** count Server Action POSTs (`next-action` request header). During a drag of a table (mouse down → several moves → hold) the count doesn't change; after the drop exactly one save fires within ~1.5 s.
3. **Offline:** `context.setOffline(true)` → add a table → "Saving…" → "Not saved" + Retry within ~25 s and exactly one toast → `page.close({ runBeforeUnload: true })` raises a `beforeunload` dialog; dismiss it so the page stays open → `setOffline(false)` → "Saved" (by the `online` event or by tapping Retry). After "Saved", `page.close({ runBeforeUnload: true })` raises no dialog.
4. **Signed out:** `context.clearCookies()` → edit → "Not saved" + the signed-out toast; the edit is still on the canvas → `loginAs(page, 'A')` again → Retry → "Saved" → reload → the edit is there.
5. **Back saves first:** add a table and tap Back immediately → URL becomes `/patterns` → the card shows "Edited just now" → reopen → the table is there.
6. **Rename + export:** tap the title → rename to "Birthday party" → header shows it → add a table during a still-pending save, then rename again → the canvas keeps the table (no revert, no "Loading…") → Export → PDF file → the download is `birthday-party-guest-list.pdf` and its text (`readPdfPages`) contains "Ana (vegetarian)".
7. **Not found:** as B, open A's pattern URL → "This venue doesn't exist or isn't yours." Same text for a random valid uuid and for `/patterns/not-a-uuid`.
8. **Corrupt doc:** set the row's doc to `{"version":2}` via `sessionFor('A')` → open it → "This venue couldn't be opened." and no canvas → the row is unchanged afterwards.
9. **Layout:** at 390 px portrait the header has two rows; at 915×412 and desktop one row; no horizontal scroll; Back, title, Retry (when shown) and Export are ≥ 44 px tall.

## Acceptance criteria
1. [ ] Opening an own venue shows its stored layout and guests, and the header shows Back, the title, "Saved ✓" and Export.
2. [ ] Each change saves about 1 s after the last edit; quick edits produce one save; no save request fires while a drag is in progress.
3. [ ] Never two saves in flight from the editor; a change during a save produces exactly one follow-up save with the latest doc.
4. [ ] After "Saved", a reload shows the same doc, and the database row equals the on-screen doc.
5. [ ] On a failed save: "Saving…" during quiet retries (2/5/10 s), then "Not saved" + Retry and exactly one toast; coming back online saves automatically; Retry saves.
6. [ ] A save that takes longer than 15 s is treated as failed (never "Saving…" forever).
7. [ ] When signed out: "Not saved" + the signed-out toast, the edits stay on screen, and after signing in again Retry saves them.
8. [ ] The server rejects an invalid doc (301 objects, unknown key) and a malformed id with `ok:false` and writes nothing; the indicator then shows "Not saved".
9. [ ] The browser warns before leaving while a save is pending, running or failed, and not when saved.
10. [ ] Back with unsaved changes saves first and then opens the dashboard, which shows the latest title and "Edited just now"; if that save fails, the page stays with "Not saved".
11. [ ] Hiding the tab saves at once.
12. [ ] Rename from the header updates the header title and the export file name; a rename (or any server re-render) never reverts unsaved canvas edits or shows "Loading…".
13. [ ] Export from the header downloads the current on-screen doc with notes and the current title.
14. [ ] Missing, someone else's, and malformed ids show the same friendly not-found page with a way back.
15. [ ] A stored doc that fails validation shows "This venue couldn't be opened.", writes nothing, and the server log contains only the id and issue paths.
16. [ ] Header: two rows at 390 px portrait, one row at 915×412 and desktop; every button ≥ 44 px with an icon and a text label; the canvas fills the rest without page scrolling.
17. [ ] `window.__konva` and `doc-json` exist only when `NODE_ENV !== 'production'`.
18. [ ] All new UI text goes through `t()`; the `placeholder.*` keys are gone.

## Implementation steps
1. **Prerequisite:** branch `task/006-editor-page-autosave` exists but is 4 commits behind `master` (it predates 008). Switch to it and fast-forward: `git merge --ff-only master`. Record `git rev-parse HEAD` in `## Notes`.
2. Read the "Read first" list, especially the two Server Action doc sections.
3. Add the i18n keys (remove `placeholder.*` only together with the page replacement in step 8).
4. Write the tests first: `useAutosave.test.ts`, `actions.test.ts`, `SaveIndicator.test.tsx`, the `RenameDialog` case, then `e2e/autosave.spec.ts`. Confirm they fail for the right reason.
5. Implement `useAutosave` until its tests pass.
6. Implement `saveDoc` until its tests pass.
7. Build `SaveIndicator`, `BackButton`, `PatternLoadError`, `EditorHeader`; make the `TitleForm`/`RenameDialog` changes; extract `DevTestHooks` and switch the playground to it (run `e2e/editor.spec.ts`, `guests.spec.ts`, `export.spec.ts` to confirm nothing changed).
8. Build `EditorPage`, replace `page.tsx`, add `not-found.tsx`, remove the `placeholder.*` keys.
9. Run `e2e/autosave.spec.ts` on all three projects; fix. Check the layout at 390×844, 915×412 and desktop.
10. Update the PRD and the 007 spec (Files → Docs).
11. Run the full DoD. Commit `test(006): ...`, `feat(006): ...`, `docs(006): ...`. Write Notes: deviations, the Back-during-hung-save observation, the dashboard freshness check, and anything 007 must know (where Share goes in the header; `EditorPage` props it will extend).

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/autosave.spec.ts`
(also re-run `e2e/editor.spec.ts e2e/guests.spec.ts e2e/export.spec.ts`, because the playground changes)

## Manual steps (human)
None before implementing: no migration, no new dependency, no new env var (the E2E users A/B from 002/003 are reused). Phone checks of the editor page go into the normal Manual QA after deploy.

## Notes
- Starting Git revision: `9f7255e6c4e82b7c0459b472bc6d4971e609c223` (branch `task/006-editor-page-autosave` already matched `master`, so no fast-forward was needed).
- **Deviation, owner-approved (2026-12-16): `proxy.ts` and `lib/auth/routes.ts` (002's files) now let Server Action POSTs through.** Before, the proxy answered a signed-out action POST (`next-action` header) with a 307 to `/`. `fetch` followed it silently, so `saveDoc` could never answer `auth`: the creator got the generic "Couldn't save" toast after about 18 s of retries instead of the D4 message. New pure helper `isServerActionRequest(method, headers)` with unit tests in `routes.test.ts`. Security is unchanged: every action authorizes itself with `getUser()` (`requireUser()` or `saveDoc`), and page loads (GET) are still redirected. Side effect: a signed-out rename or delete on the dashboard now gets its proper `requireUser()` redirect to `/` instead of a generic error.
- **Deviation, owner-approved: `e2e/dashboard.spec.ts` (003's file).** Two expected texts changed from Next's default "This page could not be found." to the D9 text. The 003 check "heading Garden party after create" still passes: the header title button sits inside an `<h1>`, whose accessible name is "Rename Garden party".
- `PatternLoadError` takes an optional `message` (`editor.page.loadError` by default, `editor.page.notFound` for D9), so `not-found.tsx` reuses it. There is no separate component for the Back link.
- Types: `useAutosave.ts` exports `AutosaveStatus`, `SaveError` (includes `network`) and `AutosaveResult`. `actions.ts` exports `SaveResult` = the same type without `network`. The hook is generic over the doc type and knows nothing about the pattern schema or i18n.
- `useAutosave` keeps its state machine in a small class outside React (`useSyncExternalStore` for the status). One case the spec leaves open: an edit made **during a quiet retry wait** doesn't restart the debounce or the retry count. The scheduled retry sends the latest doc. Otherwise a creator editing while offline would never reach "Not saved". The `online` event during a retry wait retries at once, starting a fresh cycle.
- `saveDoc(id, doc: unknown)`: the doc parameter is `unknown` because action arguments are untrusted. `PatternDocSchema` parses it before any database call.
- **Back during a hung save (measured with a stalled request in Playwright, desktop):** Back shows a spinner. After the 15 s timeout the hook reports `network`, the header shows "Not saved" + Retry, and the page stays (15.3 s). Next's router does not hold the navigation itself: per `app-router-instance.js`, navigations take priority over pending actions. Once the stall was lifted, Back saved and navigated in about 1.1 s.
- **Dashboard freshness:** no `revalidatePath` in `saveDoc`, and Back still lands on a dashboard that shows "Edited just now" and the renamed title (e2e test 5 and the rename path in test 6).
- **E2E timing:** the dev server compiles routes on first use and is slow under several workers. The spec uses a 90 s test timeout and 15 s waits for server-bound steps (save done, rename dialog closed, URL after Back). Assertions that measure *our* timing (no save during a held drag, one save within 2.5 s of the drop) keep tight limits.
- **Pre-existing, not changed:** `e2e/dashboard.spec.ts` fails when its three projects run in parallel. They share user A, and `deleteAllPatterns` in `beforeEach` deletes the other projects' patterns. It passes 27/27 with `--workers=1`. For the same reason, running `dashboard.spec.ts` together with `autosave.spec.ts` can delete patterns mid-test, and its last test (Sign out) revokes user A's session everywhere. Worth handling in 103.
- **For 007:** add Share to `EditorHeader` next to `ExportButton`. In the D7 grid it goes in the last column on both layouts, so add one `auto` column to both grid templates, or wrap Export + Share in one cell. `EditorPage` props are `{ id, title, initialDoc }`. 007 will likely add `shareEnabled`, `shareToken` and `showNotes` as initial values, selected in `page.tsx`, which today selects only `id, title, doc`.
- AC 17 check: after `pnpm build`, neither `doc-json` nor `__konva` appears anywhere under `.next/static` or `.next/server/app/patterns`.

## Manual QA
Review on 2026-12-20, at HEAD `577e9d6`, against start revision `9f7255e`. **No FAIL.**

**Checks run:** `pnpm typecheck` passed (exit 0). `pnpm lint` passed (exit 0). `pnpm test` passed: 28 files, 391 tests. Supabase MCP (dev, read-only): `patterns` has RLS enabled, owner-only SELECT and UPDATE policies (`owner_id = auth.uid()`), no `anon` grant, a `patterns_doc_size` check under 512 000 bytes, and a `patterns_set_updated_at` BEFORE UPDATE trigger that sets `updated_at := now()`. A throwaway `scripts/verify.ts` was run and then deleted. Playwright and `pnpm build` were not run (the review prompt doesn't allow them).

| AC | Verdict | Evidence / reason |
|---|---|---|
| 1 | MANUAL | Step 1 |
| 2 | MANUAL | Hook debounce passes unit tests 2 and 3b. The no-save-mid-drag rule depends on the 004 Editor in a real browser (step 2). |
| 3 | PASS | `useAutosave.test.ts` tests 3, 3b and 9b pass: no second call while one is in flight, and exactly one follow-up with the latest doc. |
| 4 | MANUAL | Step 3 |
| 5 | MANUAL | Hook logic passes unit tests 4, 7 and 8, and the indicator text passes `SaveIndicator.test.tsx`. The toast and the real offline/online flow need a browser (step 4). |
| 6 | PASS | `useAutosave.test.ts` test 6 passes: a save that never resolves becomes `network` after 15 s, enters retries, and its late result is ignored. Test 6b covers a thrown save. Step 5 is an optional end-to-end confirmation. |
| 7 | MANUAL | Steps 6–7. One uncertainty (U1) is below. |
| 8 | PASS | `actions.test.ts`: 301 objects, an unknown key and a malformed id each return `ok:false` with `from()` never called. `useAutosave.test.ts` test 5 (`invalid`) puts the hook in `error`. `SaveIndicator.test.tsx` shows `error` as "Not saved". |
| 9 | MANUAL | Unit test 10 passes (`defaultPrevented` while pending/saving/error, not while saved). Whether the browser actually shows a prompt is browser-specific (step 8). |
| 10 | MANUAL | `flush()` passes unit tests 9–9d. The DB trigger that bumps `updated_at` is confirmed. Navigation needs a browser (step 9). |
| 11 | PASS | `useAutosave.test.ts` test 11 passes: `visibilitychange` with `hidden` saves at once. |
| 12 | MANUAL | `RenameDialog.test.tsx` passes: `onRenamed` receives the trimmed title. The no-revert / no-"Loading…" part on server re-render needs a browser (step 10). |
| 13 | MANUAL | Step 11 |
| 14 | MANUAL | RLS confirms another owner's row is invisible (SELECT policy). The rendered page needs a browser (step 12). |
| 15 | MANUAL | The verify script fed `PatternDocSchema` `{"version":2}`, a doc whose guest name was a marker string, and a doc with an unknown key. The logged paths were `["version","room","objects"]`, `["objects.0.guests.0.note"]` and `[""]`, with no values leaked. The page render, the server log and "row unchanged" need step 13. |
| 16 | MANUAL | Step 14 |
| 17 | PASS | The verify script rendered `DevTestHooks` in jsdom. With `NODE_ENV=production`: no `doc-json` and no `window.__konva`. With `development`: both present. The existing `.next` production build contains no `doc-json` or `__konva` under `.next/static` or `.next/server/app`. That build includes 006 code, but it is from 2026-12-16 12:01 and the commits are from 12:10, and it was not rebuilt. |
| 18 | PASS | `pnpm typecheck` passes, and `t()` only accepts `MessageKey`. A grep of the 9 new or changed UI files found no JSX text literals and no literal `aria-label`/`title`/`placeholder` attributes. A grep for `placeholder.editorSoon` / `placeholder.back` found nothing. |

**Uncertainties (not defects, not resolved by assuming):**
- **U1, revoked session (AC 7 / D4).** Test 4 of the e2e clears the cookies, so `saveDoc`'s `getUser()` sets no cookies. With a *revoked* session (cookies still present, e.g. after a sign-out elsewhere), supabase-js may clear the cookies inside the action. Per the Next docs, setting cookies in an action re-renders the current page. That re-render runs `requireUser()`, which may `redirect('/')` and lose the on-screen edits. Not observed. Step 7 checks it.
- **U2.** The "Back during a hung save" measurement in Notes is the implementer's own and wasn't re-run.
- **U3.** Commit `577e9d6` (removes `experimental.agentFeedback` from `next.config.ts` and its block from `AGENTS.md`) is on this branch but is not 006 scope. It looks owner-made and harmless. Confirm it belongs here before merging.
- **U4.** `beforeunload` calls only `preventDefault()`, as the spec says. Older Safari versions may need `returnValue` as well (step 8).

**Steps** (run `pnpm dev`, sign in as a test user, use desktop Chrome unless a step says otherwise. In DevTools → Network, Server Action saves show up as `POST /patterns/<id>` with a `next-action` request header.)
1. **AC 1.** On `/patterns`, tap a venue that has tables and guests. Expected: a short "Loading…", then a header with **Back**, the title with a pencil icon, a check icon with **Saved**, and **Export**. The canvas shows the stored tables, guests and notes.
2. **AC 2.** With Network open, add one table. Expected: "Saving…" → "Saved", and exactly one save POST about 1 s after the add. Add three tables less than 1 s apart. Expected: one POST, about 1 s after the last one. Press and hold a table, move it around for 5 s without releasing. Expected: no POST during the hold, then exactly one POST within about 1.5 s of releasing.
3. **AC 4.** After "Saved", reload. Expected: the same layout. In the Supabase dashboard SQL editor (dev), run `select doc from patterns where id = '<id>'`. Expected: the same tables, guest names and notes as on screen.
4. **AC 5.**
   - (a) Set Network to **Offline**. Add a table. Expected: "Saving…" for about 20 s, then red **Not saved** + **Retry**, and exactly one toast: "Couldn't save your changes. Check your connection and tap Retry." The table stays on the canvas.
   - (b) Set Network back to **No throttling**. Expected: it saves without a tap and shows **Saved**.
   - (c) Block the request URL pattern `*patterns*` (Network → right-click → Block request URL). Add a table and wait for **Not saved**. Unblock it, then tap **Retry**. Expected: **Saved**.
5. **AC 6 (optional).** Add a custom throttling profile with 20 000 ms latency, select it, and add a table. Expected: it never stays on "Saving…" forever. It reaches **Not saved** + Retry within about 2 minutes.
6. **AC 7.** Open the editor. In DevTools → Application → Cookies, delete every `sb-*` cookie for this host. Add a table. Expected: **Not saved** and the toast "You were signed out. Sign in again in a new tab, then tap Retry." The page doesn't navigate and the table stays. Sign in again in a new tab, come back and tap **Retry**. Expected: **Saved**. Reload: the table is there.
7. **AC 7 / U1.** Sign in with the same account in a normal window (W1) and an incognito window (W2). In W1, open the editor. In W2, tap **Sign out** on the dashboard. In W1, add a table. Expected: W1 stays on the editor with **Not saved** + the signed-out toast, and the table is still visible. **If W1 jumps to the sign-in page or the table disappears, report it as a defect.**
8. **AC 9.** Add a table and try to close the tab within 1 s. Expected: the browser's "Leave site?" prompt. Cancel it. Go offline until **Not saved**, then try to close. Expected: the prompt again. Go back online and wait for **Saved**, then close. Expected: no prompt. If a Mac/iPhone is available, repeat once in Safari.
9. **AC 10.**
   - (a) Rename the venue from the header to "QA venue 2", add a table, and tap **Back** at once. Expected: Back shows a spinner, then the dashboard opens and the card shows "QA venue 2" and "Edited just now". Reopen the venue: the table is there.
   - (b) Go offline, add a table and tap **Back**. Expected: a spinner, then the page stays on the editor with **Not saved** + Retry (no 20 s of quiet retries).
10. **AC 12.** Add a table and, within 1 s, tap the title and rename it to "Birthday party", then Save. Expected: the "Venue renamed" toast, and the header shows "Birthday party". The just-added table is still on the canvas, no "Loading…" line appears, and the status ends at **Saved**. On desktop, hovering the title shows the full name.
11. **AC 13.** Open a table and add guest "Ana" with note "vegetarian". Close the sheet and tap **Export → PDF** at once. Expected: the file is named `birthday-party-guest-list.pdf` and contains "Birthday party" and "Ana (vegetarian)". Repeat with **Excel**: the `.xlsx` contains Ana with the note.
12. **AC 14.** As user A, copy a venue URL. As user B (another browser), open it. Expected: "This venue doesn't exist or isn't yours." and a **Back to your venues** button (icon + text) that opens `/patterns`. Open `/patterns/00000000-0000-4000-8000-000000000000` and `/patterns/not-a-uuid`. Expected: the same text in both.
13. **AC 15.**
    - (a) Create a scratch venue. In the Supabase dashboard SQL editor (dev), run `update patterns set doc = '{"version":2}' where id = '<id>'`, then note `updated_at`.
    - (b) Open `/patterns/<id>`. Expected: "This venue couldn't be opened. Please reload the page." and a Back button, with no canvas and no save status.
    - (c) Check the `pnpm dev` terminal. Expected: it logs `Stored pattern doc failed validation` with only `id` and `paths: [ 'version', 'room', 'objects' ]`.
    - (d) Re-run the select. Expected: `doc` and `updated_at` are unchanged. Delete the scratch venue.
14. **AC 16.** Use the DevTools device toolbar at **390×844**. Expected: two header rows ([Back][Title ✎] / [Saved …][Export]), no horizontal scrollbar, the canvas filling the rest, and no page scroll. Rename to an 80-character title: it truncates with "…". Expected at **360×780**: nothing wraps or overflows. Expected at **915×412** and at desktop 1280×800: one header row. Inspect Back, the title button, Retry (while offline) and Export. Expected: each is at least 44 px tall and shows an icon and a text label.
