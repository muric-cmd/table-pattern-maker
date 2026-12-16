# 006: Editor page + autosave

**Goal:** The real editor route `/patterns/[id]` loads the creator's pattern from Supabase, autosaves every change, shows the save status, and offers the creator's export.
**Depends on:** 003, 004, 005, 008 · **Parallel with:** — · **PRD refs:** FR-15, FR-21 (creator side), NFR-06

## Read first
- `docs/PRD.md` §4 (FR-15), §6, §8
- `node_modules/next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/not-found.md`
- `node_modules/next/dist/docs/app/guides/server-actions.md`
- `node_modules/next/dist/docs/app/getting-started/mutating-data.md`

## Files
- `app/patterns/[id]/page.tsx` (replaces the 003 placeholder; Server Component)
- `app/patterns/[id]/actions.ts` (`'use server'`: `saveDoc(id, doc)`)
- `components/editor/EditorPage.tsx` (client: owns the doc state, autosave and header)
- `components/editor/SaveIndicator.tsx`
- `lib/hooks/useAutosave.ts` (+ `useAutosave.test.ts`)
- `e2e/autosave.spec.ts`
- `lib/i18n/en.ts` (keys)

## Spec
- `page.tsx`: `const { id } = await params`. Select `id, title, doc, share_enabled, share_token, show_notes` via the server client (RLS). If there is no row, call `notFound()`. Parse `doc` with `PatternDocSchema.safeParse`. If parsing fails, fall back to `emptyDoc()` and log server-side (this should never happen). Render `<EditorPage initial={...} />`.
- Header (compact, one row on mobile): ← back to `/patterns` · title (truncated) · `SaveIndicator` · **Share** button (renders a disabled stub until 007 wires it) · `ExportButton` (`components/export/ExportButton.tsx`) with `includeNotes={true}` and the **current** doc.
- `useAutosave(doc, save, { delay: 1000 })`:
  - It runs on every doc change except the initial value.
  - It debounces for 1000 ms and then calls `save`.
  - Saves are serialized: never two in flight. If a change happens while saving, it saves again afterwards with the latest doc.
  - Status: `idle | pending | saving | saved | error`.
  - `retry()` re-sends the latest doc.
  - While the status is `pending`, `saving` or `error`, a `beforeunload` handler warns the user.
  - When the tab becomes hidden (`visibilitychange`), it flushes immediately.
- `saveDoc(id, doc)`: `getUser()` (throws if there is no user) → `PatternDocSchema.parse(doc)` → `update patterns set doc where id` → returns `{ ok: true, updatedAt }`, or `{ ok:false }` if 0 rows were updated.
- `SaveIndicator` shows "Saving…" (spinner), "Saved ✓", or "Not saved" with a **Retry** button (red text). On error it also shows one toast (not one per attempt).

## Out of scope
The Share dialog contents (007), conflict resolution, version history, offline queueing, renaming the title from the editor.

## Tests to write first
- `useAutosave.test.ts` (fake timers): debounces several changes into a single save. A change during a save triggers exactly one follow-up save with the latest doc. An error sets the status to `error`, and `retry` succeeds. The initial value does not save.
- `e2e/autosave.spec.ts` (mobile, `loginAs('A')`):
  - Create a pattern, add 2 tables and 1 guest, and wait for "Saved". Reload, and everything is still there.
  - Offline: `context.setOffline(true)` → make an edit → "Not saved" + Retry → go back online → Retry → "Saved".
  - User B opening A's pattern URL gets the 404 page.

## Acceptance criteria
- [ ] No save request is fired while the user is still dragging (only on change commits).
- [ ] The server rejects an invalid doc (for example 301 objects) with `ok:false` and the indicator shows the error.
- [ ] The creator export downloads with notes included.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/autosave.spec.ts`

## Manual steps (human)
None.
