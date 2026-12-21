# 007: Sharing + public viewer

**Goal:** From the editor, the creator opens **Share**, turns on a link, copies it and sends it. Anyone with the link sees the venue read-only, taps a table to see who sits there, and downloads the guest list, with no account. The creator can turn the link off (the old link dies) and make a new link (the old one dies, the new one works), and chooses whether viewers see notes.
**Depends on:** 002, 006, 008 (all `.DONE.md`) · **Parallel with:** — · **Blocks:** 009 · **PRD refs:** FR-16, FR-17, FR-18, FR-21 (viewer side), NFR-02, NFR-04, NFR-05, §6, §8

## User journey
1. The creator finishes a venue in the editor and taps **Share** (icon + text, next to Export). If a change is still saving, the button shows a spinner until the save finishes, and then the Share sheet opens.
2. The sheet says **Link sharing: off**, with one sentence: "Anyone with the link can see the layout and guest names." They flip the switch. It shows a spinner for a moment, then the link appears with a big **Copy link** button (plus **Share…** on phones that have a share sheet).
3. They tap **Copy link** ("Link copied") and paste it into WhatsApp.
4. A guest opens the link on a phone without signing in. They see the venue title, the drawing (pan, pinch, +/−/Fit) and **Export**. They tap a table: a sheet slides up with "Table 3 · Family", the numbered guest names and "4 guests". Notes appear only if the creator allowed it.
5. Later the creator opens Share and turns the link **off**. They confirm "Turn off the link?". Anyone who opens the old link now sees "This link is off or doesn't exist." If the creator turns sharing on again, they get a **new** link.
6. Or, while the link is on, the creator taps **Generate new link** and confirms. The old link dies at once, and the sheet shows the new one to copy and send.

## Read first
- `docs/PRD.md` §4 (FR-16…FR-18, FR-21), §5 (NFR-02, NFR-04, NFR-05), §6 (table + RPC), §8
- `docs/tasks/006-editor-page-autosave.DONE.md`: Notes "For 007" (header grid, `EditorPage` props), Architecture (server re-renders must not reset the editor, no `revalidatePath`), D7 header layout
- `docs/tasks/004-canvas-editor.DONE.md` Notes (readOnly tap → `onTableTap` at once; Editor needs a definite-height parent)
- `docs/tasks/005-table-guests-sheet.DONE.md` Notes (viewer builds its own sheet; reuse `useShortLandscape` and the Drawer sizing)
- `docs/tasks/008-export.DONE.md` (`ExportButton` props; `readXlsx` in `lib/export/readback.test-utils.ts`)
- `supabase/migrations/0001_patterns.sql` (`share_token` default format, `get_shared_pattern`)
- `app/patterns/[id]/actions.ts` + `actions.test.ts` (Server Action and its test pattern to copy), `app/patterns/[id]/page.tsx`, `components/editor/EditorPage.tsx`, `EditorHeader.tsx`, `BackButton.tsx` (flush-then-act pattern), `components/editor/Editor.tsx`, `components/export/ExportButton.tsx`, `components/dev/DevTestHooks.tsx`, `e2e/helpers/*`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md`
- `node_modules/next/dist/docs/app/api-reference/file-conventions/not-found.md`
- `node_modules/next/dist/docs/app/api-reference/functions/generate-metadata.md`: `robots`, and the section on runtime data in `generateMetadata` with Cache Components (around "dynamic marker"), plus the two linked `messages/blocking-prerender-metadata-*.md` pages
- `node_modules/next/dist/docs/app/guides/data-security.md`
- `node_modules/next/dist/docs/app/guides/lazy-loading.md` (`next/dynamic` in Client Components)

## Decisions (planning Q&A, 2026-12-20)
| # | Question | Decision |
|---|---|---|
| D1 | First tap on Share when the link is off | **The sheet opens with the "Link sharing" switch off.** One tap on the switch turns it on. Nothing goes public just because the sheet was opened. |
| D2 | Turn off, then on again | **Always a new link.** Turning the link off also replaces `share_token` in the same update, so the old link is dead for good. Turning it on later shows the new token. (This changes the PRD's off/on = pause. Update FR-16.) |
| D3 | Confirmations | **Both** "turn off" and "Generate new link" open an AlertDialog first. Cancel changes nothing. |
| D4 | Panel | **Bottom sheet (Drawer), like Export**, with Close (icon + text) at the top right and the same sizing. |
| D5 | Share button position | **Next to Export, after it.** Phone (below `sm`): row 2 is [status ……][Export][Share]. From `sm` up: [Back][Title ……][status][Export][Share]. |
| D6 | Unsaved edits | **Save first, then open.** Same pattern as Back: if the status isn't `saved`, Share calls `flush()` and shows a spinner (disabled). It opens the sheet when `flush()` settles. If it resolved `false`, the sheet shows a warning line: "Your latest changes aren't saved yet, so viewers won't see them." |
| D7 | Notes switch | **In 007.** "Show notes to viewers" (default off) is in the Share sheet, **visible only while the link is on**. Its value is kept when the link is off. |
| D8 | Viewer freshness | **On load/reload only.** The viewer page fetches the latest saved version per request. No live updates, polling or refetch on focus. |
| D9 | Viewer page title | **The venue title:** `"{title} – Table Pattern Maker"`. The page is `noindex, nofollow`. Previews show only the title, never guest names. |
| D10 | Viewer bundle | **Lazy-load edit-only parts.** `Editor.tsx` loads `ActionBar`, `Toolbar`, `SelectionBar`, `TableSheet`, `AreaDialog`, `DeleteObjectDialog` and `RotateHint` through `next/dynamic`, and renders them only when `!readOnly`. Creator behavior is unchanged. |
| D11 | New token source | **Server Action, no migration.** A CSPRNG makes 18 random bytes (144 bits), base64url-encoded with no padding: 24 characters, the same format as the DB default. It is written by a normal RLS-scoped `update`. **No `0002` migration**, so you have no SQL to run by hand. |
| D12 | Switch feedback | **Wait for the server (not optimistic).** A switch or button shows a spinner and is disabled while its action runs. The UI changes only after success, so a link is shown only when it is really on. A failure shows a toast and changes nothing. |

## Included behavior
**Pure share rules** in `lib/pattern/share.ts` (no React, no Supabase, works in Node and the browser):
- `SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{24}$/` and `ShareTokenSchema` (zod string matching it).
- `newShareToken(): string`: 18 bytes from `globalThis.crypto.getRandomValues`, base64url without padding (24 chars). Only Server Actions call it.
- `shareUrl(origin: string, token: string): string` → `${origin}/v/${token}`.
- `ShareState = { shareEnabled: boolean; shareToken: string; showNotes: boolean }`.
- `SharedPatternSchema`: zod for the RPC result `{ title: string (1–80), doc: PatternDocSchema, show_notes: boolean }`, mapped to `{ title, doc, showNotes }`.

**Server Actions** `app/patterns/[id]/share-actions.ts` (`'use server'`):
- `setSharing(id: string, enabled: unknown)`, `setShowNotes(id: string, show: unknown)`, `regenerateLink(id: string)`.
- Each one: `createClient()` → `auth.getUser()` (no user → `{ ok:false, reason:'auth' }`, no redirect, same reason as 006 D4) → zod-parse the id (`PatternIdSchema`; bad → `notFound`) and the boolean (bad → `invalid`) → one `update ... .eq('id', id).select('share_enabled, share_token, show_notes')` through RLS.
  - `setSharing(true)` → `{ share_enabled: true }` (token untouched).
  - `setSharing(false)` → `{ share_enabled: false, share_token: newShareToken() }` (D2).
  - `regenerateLink` → `{ share_token: newShareToken() }`.
  - `setShowNotes(b)` → `{ show_notes: b }`.
- Returns `ShareResult = { ok: true; state: ShareState } | { ok: false; reason: 'auth' | 'notFound' | 'invalid' | 'server' }`. 0 rows → `notFound`. DB error (including the negligible unique-token collision) → `server`. Never throws for expected failures.
- **No `revalidatePath`** (006: it would re-render the editor route). The dashboard's "Link on" badge refreshes on navigation, as it does today.

**Editor page wiring**
- `app/patterns/[id]/page.tsx` also selects `share_enabled, share_token, show_notes` and passes `initialShare: ShareState` to `EditorPage`.
- `EditorPage` keeps `share` in state, initialized once from the prop (a server re-render must not reset it, same rule as `doc`/`title`). It passes `share`, `setShare`, `status` and `flush` to the header.
- `EditorHeader`: adds `ShareButton` after `ExportButton` (D5). Update both grid templates (one more `auto` column, or Export + Share in one cell). Keep 006 D7: no wrap and no horizontal overflow at 360 px in every save state, including "Not saved + Retry". The status text truncates first, and Export, Share and Retry keep their labels.

**`ShareButton`** `components/share/ShareButton.tsx` (client): Button (Share icon + "Share", h-11). Tap: if `status === 'saved'`, it opens the sheet. Otherwise it shows a spinner, is disabled, `await flush()`, then opens the sheet, passing `unsaved = !result` (D6).

**`ShareDialog`** `components/share/ShareDialog.tsx` (client), a Drawer sized like Export:
- Header: title "Share this venue", Close button.
- If `unsaved`: the warning line at the top (muted, alert icon).
- **"Link sharing"** Switch + hint "Anyone with the link can see the layout and guest names."
  - Off → on: call `setSharing(id, true)` with a spinner on the switch (D12). On success → `onShareChange(state)`.
  - On → off: open an AlertDialog first (D3): "Turn off the link?" / "People who have the link won't be able to open it. If you turn it on again, you'll get a new link." / [Cancel] [Turn off]. Confirm → `setSharing(id, false)` → toast "Link turned off".
- **Only while on:**
  - A read-only `Input` (label "Link") with `shareUrl(window.location.origin, token)`. It selects all on focus.
  - **Copy link** (primary, full width, icon + text, ≥ 44 px) → `navigator.clipboard.writeText(url)` → toast "Link copied". If the clipboard is missing or rejects (e.g. plain-http LAN testing): select the input text and toast "Couldn't copy. Select the link and copy it yourself."
  - **Share…** (outline), rendered only when `typeof navigator.share === 'function'` → `navigator.share({ title, url })`. An `AbortError` (the user closed the sheet) is silent. Other errors show the copy-failed toast.
  - **"Show notes to viewers"** Switch + hint "When off, viewers never see guest notes, not even in downloads." → `setShowNotes` (D12).
  - **Generate new link** (outline, refresh icon) → AlertDialog: "Make a new link?" / "The old link will stop working. Anyone who has it will need the new one." / [Cancel] [Make new link] → `regenerateLink` → the input shows the new URL, toast "New link ready. Copy it and send it again."
- Errors (any action, `ok:false` or thrown): `auth` → "You were signed out. Sign in again in a new tab, then try again." · `notFound` → existing `save.gone` "This venue no longer exists." · `invalid` / `server` / thrown → "Couldn't change sharing. Check your connection and try again." Nothing changes on screen.
- While any action is pending, every control in the sheet is disabled (one action at a time; Server Actions are queued anyway).

**Viewer route** `/v/[token]` (public; `proxy.ts` already leaves `/v/*` alone, so no change there)
- `app/v/layout.tsx`: `export const metadata = { robots: { index: false, follow: false } }`. Every `/v/*` page inherits it, including not-found and errors. The layout renders only `children`.
- `app/v/[token]/page.tsx` (Server Component): the data part sits inside `<Suspense fallback={t('common.loading')}>` (Cache Components, same structure as `/patterns/[id]`).
  - `const { token } = await params`. If `ShareTokenSchema` fails → `notFound()` (no DB call).
  - `await connection()`, then `createClient()` (server client; the anon role for visitors, `authenticated` for a signed-in creator; the RPC is granted to both) → `rpc('get_shared_pattern', { p_token: token })`. The fetch is wrapped in React `cache()` so `generateMetadata` and the page share one call per request.
  - `null` → `notFound()`. RPC error, or a result that fails `SharedPatternSchema` → `<ViewerLoadError />` ("This seating plan couldn't be opened. Please try again later.") plus `console.error` with the zod issue **paths** only (never values, never the token).
  - Success → `<ViewerPage title doc showNotes />`.
  - `generateMetadata`: success → `{ title: t('viewer.pageTitle', { title }) }`. Otherwise → `{ title: t('app.name') }`. Follow the Next docs for runtime data in `generateMetadata` under Cache Components. If it needs a different structure than the above, record it in Notes. **No Open Graph image or description containing guest data.**
- `app/v/[token]/not-found.tsx`: "This link is off or doesn't exist." + "Ask the person who sent it for a new link." No sign-in button, no link to the app (FR-16/FR-18). The **same text** for a malformed token, an unknown token, a turned-off link and a replaced token.
- **No** `.from('patterns')` anywhere in the viewer code. Viewers use only the RPC (NFR-04).

**`ViewerPage`** `components/viewer/ViewerPage.tsx` (client): `h-dvh` flex column, no page scroll.
- Header, one row at every width: `<h1>` title (truncates, full title in `title` attribute) ……… `ExportButton doc title includeNotes={showNotes}`. The doc is already stripped in SQL; `includeNotes` only controls formatting.
- Body `min-h-0 flex-1`: `<Editor doc={doc} onChange={noop} readOnly onTableTap={setSheetTableId} />`. `noop` is a module-level constant, so pan, pinch, +/−/Fit work as in 004.
- `<DevTestHooks doc={doc} />` (dev-only, as in 006 D12) so the e2e canvas helpers work. It never renders in production.
- No editing controls, no sign-in prompt, no autosave, no refetch (D8).

**`TableGuestsSheet`** `components/viewer/TableGuestsSheet.tsx` (client): a Drawer with the same sizing as `TableSheet`/Export (reuse `useShortLandscape`). Props `{ table: Table | null; onClose }`.
- Title: "Table {n}", or "Table {n} · {name}" when the table has a name. Close button (icon + text).
- An `<ol>` of guests in entry order. Name, and below it the note in muted text **only if the note exists in the data**.
- Footer count: "No guests at this table yet." / "1 guest" / "{n} guests".
- No inputs, so no keyboard provider.

**Editor lazy split (D10)** in `components/editor/Editor.tsx` (004/005's file, listed here on purpose): replace the static imports of `ActionBar`, `Toolbar`, `SelectionBar`, `TableSheet`, `AreaDialog`, `DeleteObjectDialog`, `RotateHint` with `next/dynamic` (keep SSR on, so the creator's page has no pop-in) and render them only when `!readOnly`. Nothing else in Editor changes.

**i18n** (`lib/i18n/en.ts`), new keys:
`share.button` "Share" · `share.title` "Share this venue" · `share.close` "Close" · `share.linkSwitch` "Link sharing" · `share.linkHint` "Anyone with the link can see the layout and guest names." · `share.linkLabel` "Link" · `share.copy` "Copy link" · `share.copied` "Link copied" · `share.copyFailed` "Couldn't copy. Select the link and copy it yourself." · `share.native` "Share…" · `share.notesSwitch` "Show notes to viewers" · `share.notesHint` "When off, viewers never see guest notes, not even in downloads." · `share.regenerate` "Generate new link" · `share.regenerate.title` "Make a new link?" · `share.regenerate.body` "The old link will stop working. Anyone who has it will need the new one." · `share.regenerate.confirm` "Make new link" · `share.regenerated` "New link ready. Copy it and send it again." · `share.off.title` "Turn off the link?" · `share.off.body` "People who have the link won't be able to open it. If you turn it on again, you'll get a new link." · `share.off.confirm` "Turn off" · `share.turnedOff` "Link turned off" · `share.saving` "Saving…" · `share.unsaved` "Your latest changes aren't saved yet, so viewers won't see them." · `share.error.failed` "Couldn't change sharing. Check your connection and try again." · `share.error.signedOut` "You were signed out. Sign in again in a new tab, then try again." · `viewer.pageTitle` "{title} – Table Pattern Maker" · `viewer.notFound` "This link is off or doesn't exist." · `viewer.notFoundHint` "Ask the person who sent it for a new link." · `viewer.loadError` "This seating plan couldn't be opened. Please try again later." · `viewer.table` "Table {n}" · `viewer.tableNamed` "Table {n} · {name}" · `viewer.guests.none` "No guests at this table yet." · `viewer.guests.one` "1 guest" · `viewer.guests.many` "{n} guests" · `viewer.close` "Close"

## Excluded behavior (Out of scope)
Password-protected links · expiry dates · view counts or analytics · comments · viewers searching for their own name · live updates, polling or refetch on focus (D8) · sharing from the dashboard card (the existing "Link on" badge stays as it is) · QR codes · custom or readable slugs · more than one link per venue · an "Edit" button or sign-in prompt on the viewer · Open Graph images or guest data in link previews · emailing or messaging the link from the app · a new SQL migration or any change to `get_shared_pattern` (D11) · `revalidatePath` in share actions · highlighting or selecting tables in the viewer · Serbian strings (102) · undo/redo (101) · anything in PRD §3.3.

## Architecture & design
- **Security (NFR-04):** viewers reach data only through `rpc('get_shared_pattern')`, which already strips `guests[*].note` in SQL when `show_notes` is off. The client never removes notes. Owners change share fields through RLS-scoped updates with the publishable key (no service role). Server Actions authorize with `getUser()` and validate with zod before any DB call. Tokens are validated before the RPC, so junk paths never hit the DB.
- **Token format stays one thing:** `newShareToken()` produces exactly the format of the 0001 column default (18 bytes → 24 base64url chars, `+/` → `-_`, no padding). `SHARE_TOKEN_RE` accepts both, and a unit test checks it against a sample of the SQL default's shape. 144 bits make a collision negligible; the `unique` constraint turns one into a `server` error, never a shared link.
- **D2 is done in one statement:** turning off writes `share_enabled=false` and the new token together, so there is no moment where the old token works while "off" is shown, and no moment where the new token is live.
- **Not optimistic (D12):** the Server Action returns the row's real state after the update, and the UI renders from that. This avoids showing a copyable link that isn't live.
- **State ownership:** `EditorPage` owns `share` (initial value from the server, never reset by re-renders, see the 006 rename/cookie-refresh note). `ShareDialog` is controlled: `{ id, title, share, onShareChange, unsaved, open, onOpenChange }`.
- **Viewer reuses the editor read-only** (CLAUDE.md: "The viewer reuses it with `readOnly`"). The lazy split (D10) keeps the edit-only UI out of the viewer's first load without forking the component. All placement or numbering logic stays in `lib/pattern/*`; the viewer adds none.
- **Freshness (D8):** `/v/[token]` is dynamic (`connection()`), never cached, so every load shows the latest saved doc (FR-16 "always the latest saved version"). D6 makes sure the creator's latest edits are saved before they copy the link.
- **noindex** lives in `app/v/layout.tsx` so it also covers not-found and error output under `/v`.
- **Privacy in logs:** viewer errors log zod paths only, never doc values or the token.
- **No new dependencies.** Icons come from `@hugeicons/core-free-icons`; Switch, Drawer, AlertDialog, Input and Sonner are already installed.

## Files
**Code**
- `lib/pattern/share.ts` + `share.test.ts` (new)
- `app/patterns/[id]/share-actions.ts` + `share-actions.test.ts` (new)
- `app/patterns/[id]/page.tsx` (select the share columns, pass `initialShare`)
- `components/editor/EditorPage.tsx`, `components/editor/EditorHeader.tsx` (006's files: share state and the Share button)
- `components/editor/Editor.tsx` (004/005's file: lazy split only, D10) + keep `Editor.test.tsx` green (switch to `findBy*` where the lazy parts are awaited)
- `components/share/ShareButton.tsx` + `ShareButton.test.tsx`, `components/share/ShareDialog.tsx` + `ShareDialog.test.tsx` (new)
- `app/v/layout.tsx`, `app/v/[token]/page.tsx`, `app/v/[token]/not-found.tsx` (new)
- `components/viewer/ViewerPage.tsx`, `components/viewer/ViewerLoadError.tsx`, `components/viewer/TableGuestsSheet.tsx` + `TableGuestsSheet.test.tsx` (new)
- `lib/i18n/en.ts` (keys above)
- `e2e/share.spec.ts` (new); `e2e/helpers/patterns.ts` may gain a `seedDocAs(user, id, doc)` helper if one doesn't exist

**Docs** (wording only)
- `docs/PRD.md` → v1.3:
  - FR-16: turning the link off also retires it, and turning it on again gives a new link (D2). Turning off and "Generate new link" both ask for confirmation (D3). Share saves pending edits first (D6).
  - §6: note that the token is replaced by the app (same format) on turn-off and regenerate.
  - §11: add **Q37** "Sharing: off retires the link, both off and regenerate confirm, token made in the Server Action, no 0002 migration (2026-12-20)".
  - §17: the last checklist line now says "Sharing off → the link shows 'This link is off or doesn't exist'. Turn it on again → a new link. Regenerate → the old link is dead."

## Tests to write first
**`lib/pattern/share.test.ts`**
1. `newShareToken()` matches `SHARE_TOKEN_RE`, is 24 chars, and decodes (base64url) to 18 bytes. 1 000 calls give 1 000 distinct values.
2. `ShareTokenSchema` accepts a DB-default-shaped token (with `-` and `_`). It rejects 23 and 25 chars, `+`, `/`, `=`, spaces, and the empty string.
3. `shareUrl('https://x.app', tok)` → `https://x.app/v/<tok>`.
4. `SharedPatternSchema`: a valid RPC result maps to `{ title, doc, showNotes }`. A doc whose guests have no `note` key is valid. A bad doc or a missing title fails.

**`app/patterns/[id]/share-actions.test.ts`** (mock `@/lib/supabase/server` like `actions.test.ts`)
5. Signed out → `{ ok:false, reason:'auth' }` for all three actions, and `from()` is never called.
6. Malformed id → `notFound`. A non-boolean `enabled`/`show` → `invalid`. `from()` is never called in either case.
7. `setSharing(id, true)` sends exactly `{ share_enabled: true }`.
8. `setSharing(id, false)` sends `share_enabled: false` **and** a `share_token` matching `SHARE_TOKEN_RE`.
9. `regenerateLink(id)` sends only a new valid `share_token`, different on each call. `setShowNotes(id, true)` sends only `{ show_notes: true }`.
10. 0 rows → `notFound`. A DB error → `server`. Success returns `state` mapped from the returned row (camelCase).

**`components/share/ShareDialog.test.tsx`** (actions mocked, sonner spied)
11. Off: the switch is unchecked. There is no link input, no Copy, no notes switch and no Generate button.
12. On: the input value is `${location.origin}/v/<token>`. Copy, the notes switch and Generate are visible. **Share…** renders only when `navigator.share` is defined.
13. Turning on: the switch is disabled while the action is pending, and the link appears **only after** it resolves. On `ok:false` → error toast, still off, no link.
14. Turning off: the AlertDialog opens and no action is called yet. Cancel → no call, still on. Confirm → `setSharing(id,false)`, then the link is hidden and the "Link turned off" toast shows.
15. Generate new link: confirm → `regenerateLink`, and the input shows the new token's URL, with a toast. Cancel → no call.
16. Copy: `clipboard.writeText` gets the URL, and the "Link copied" toast shows. If `writeText` rejects → the copy-failed toast shows and the input text is selected.
17. Notes switch calls `setShowNotes` with the new value and is disabled while pending.
18. With `unsaved` true, the warning line is shown. Without it, it isn't.
19. Each error reason shows its own message (`auth`, `notFound`, `server`, thrown).

**`components/share/ShareButton.test.tsx`**
20. With `status='saved'`, a tap opens the sheet without calling `flush`.
21. With `status='pending'`, a tap calls `flush`, and the button is disabled with a spinner until it resolves. `true` → the sheet opens without the warning. `false` → the sheet opens with the warning.

**`components/viewer/TableGuestsSheet.test.tsx`**
22. Title "Table 3" without a name, and "Table 3 · Family" with one.
23. Guests are listed in entry order as an ordered list. A note is shown only for guests that have one.
24. Footer: 0 → "No guests at this table yet.", 1 → "1 guest", 4 → "4 guests".

**`components/editor/Editor.test.tsx`** (extend)
25. Edit mode still shows the toolbar (awaited). readOnly renders no toolbar, no action bar and no rotate hint, and never mounts `TableSheet`.

**`e2e/share.spec.ts`** (all three Playwright projects; user A plus a fresh no-cookie context for the viewer. Use a unique venue title per project so parallel projects don't collide.)
1. As A, create a venue whose doc has table 1 "Family" with Ana (note "vegetarian") and Marko, and an empty table 2. Open it in the editor and tap **Share**. The switch is off and there is no link. Turn it on and read the link from the input. The link matches `/v/[A-Za-z0-9_-]{24}$`.
2. Viewer context: open the link. The title and canvas are visible, with no Share and no toolbar. Tap table 1 → "Ana" and "Marko" are visible and "1 guest"/"2 guests" is correct. **"vegetarian" is in neither `page.content()` nor the body of any response** the page received (document + RSC). Tap table 2 → "No guests at this table yet." The HTML has `<meta name="robots" content="noindex, nofollow">`, and the document title is "<venue> – Table Pattern Maker".
3. Viewer: Export → Excel file → the download's cells (`readXlsx`) contain "Ana" and no "vegetarian".
4. As A, turn on "Show notes to viewers". Viewer reloads → "vegetarian" is visible in table 1's sheet and appears in the .xlsx.
5. As A, edit: add a guest "Jovan" to table 2 and tap Share at once. The sheet opens only after the save (the DB row has Jovan when the sheet appears). Viewer reloads → Jovan is visible.
6. As A, tap **Generate new link** → Cancel → the link is unchanged. Tap it again → confirm → the link changes. Viewer: the old link → "This link is off or doesn't exist." The new link works.
7. As A, turn sharing off → Cancel → still on. Turn it off → confirm → no link is shown. Viewer: the last link → the not-found text. As A, turn it on again → the link differs from every earlier one, and it works for the viewer (D2).
8. Viewer: `/v/not-a-token` and `/v/` + 24 random valid chars → the not-found text, with no sign-in button.
9. Mobile project only: the viewer at 390×844 and 915×412 has no horizontal scroll, the header is one row, and +/−/Fit work.

## Acceptance criteria
1. Share sits next to Export (D5) with an icon and text, ≥ 44 px. At 360, 390, 915×412 and desktop the header doesn't wrap or overflow, in every save state.
2. With a save pending or failed, Share saves first and then opens. A failed save shows the unsaved warning in the sheet (D6).
3. With the link off, the sheet shows only the switch and its hint. Turning it on shows the link only after the server confirms (D12).
4. Copy link puts the exact URL on the clipboard and toasts. A clipboard failure gives a visible fallback. Share… appears only where `navigator.share` exists.
5. Turning off asks for confirmation. After confirming, the old link shows "This link is off or doesn't exist.", and turning it on again gives a different link (D2, D3).
6. Generate new link asks for confirmation. After confirming, the old link is dead and the new one works.
7. "Show notes to viewers" defaults to off and is visible only while the link is on. When off, notes are absent from the viewer's HTML, RSC payload and network responses, and from viewer downloads. When on, they appear in the sheet and in downloads.
8. `/v/<token>` works without an account on mobile portrait, landscape and desktop. It shows the title, a read-only canvas with pan/zoom/Fit and Export, and **no** editing controls, sign-in prompts or autosave.
9. Tapping a table in the viewer opens the guest sheet with the title, numbered guests and count (notes only if allowed). Empty tables say so.
10. The viewer shows the latest saved version on each load (D8).
11. Malformed, unknown, turned-off and replaced tokens all show the same not-found text, with no sign-in pressure. A malformed token makes no DB call.
12. Every `/v/*` response carries `robots: noindex, nofollow`. The page title is "{venue} – Table Pattern Maker". No guest data appears in metadata.
13. Viewer code reads data only through `rpc('get_shared_pattern')`. There is no `.from('patterns')` under `app/v` or `components/viewer`, and no service-role key anywhere.
14. Share actions call `getUser()`, validate with zod before any DB call, update through RLS, and never accept a client-supplied token. A user can't change another user's venue (RLS → `notFound`).
15. `Editor` loads the edit-only parts via `next/dynamic` and doesn't render them in readOnly. The creator's editor behaves exactly as before: `e2e/editor.spec.ts`, `guests.spec.ts`, `export.spec.ts` and `autosave.spec.ts` still pass.
16. No new migration and no new dependency. All new UI text goes through `t()`.

## Implementation steps
1. **Prerequisites:** confirm 002, 006 and 008 are `.DONE.md` (they are). Create the branch `task/007-sharing-viewer` from `master` and record `git rev-parse HEAD` in `## Notes`. Through the read-only Supabase MCP (dev), confirm `get_shared_pattern` exists, is `security definer`, and is executable by `anon`, and that `patterns` has the three share columns. Stop and ask if not.
2. Read the "Read first" list, especially the `generateMetadata` + Cache Components section.
3. Add the i18n keys.
4. Write the tests first (1–25 and `e2e/share.spec.ts`). Confirm they fail for the right reason.
5. Implement `lib/pattern/share.ts` until its tests pass.
6. Implement `share-actions.ts` until its tests pass.
7. Do the Editor lazy split (D10). Run `Editor.test.tsx`, then `e2e/editor.spec.ts guests.spec.ts export.spec.ts autosave.spec.ts` to confirm no regression.
8. Build `ShareDialog` and `ShareButton`. Wire `page.tsx` → `EditorPage` → `EditorHeader`. Check the header at 360/390/915×412/desktop in the saved, saving and error states.
9. Build `app/v/layout.tsx`, `page.tsx`, `not-found.tsx`, `ViewerPage`, `ViewerLoadError` and `TableGuestsSheet`.
10. Run `e2e/share.spec.ts` on all three projects and fix what fails. After `pnpm build`, check that the `/v/[token]` client chunks don't contain the edit-only components (e.g. grep `.next/static` chunks referenced by the route's client manifest for a string unique to `Toolbar`/`TableSheet`), and record the result in Notes.
11. Update the PRD (Files → Docs).
12. Run the full DoD. Commit `test(007): ...`, `feat(007): ...`, `docs(007): ...`. Write Notes: deviations, how `generateMetadata` was made to work with Cache Components, the bundle check result, and anything 009 must know.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/share.spec.ts`
(also re-run `e2e/editor.spec.ts e2e/guests.spec.ts e2e/export.spec.ts e2e/autosave.spec.ts`, because `Editor.tsx` and the editor header change)

## Manual steps (human)
None before implementing: no migration (D11), no new dependency, no new env var. The E2E user A from 002/003 is reused. Phone checks (native share sheet, copying on a real phone, opening the link in WhatsApp) go into the normal Manual QA after deploy (owner preference).

## Notes
- Starting Git revision: `9204c71de50332de1939628a72498f2e428f09f1` (branch `task/007-sharing-viewer` cut from `master`; the uncommitted planning edit to this file was carried over).
- Step 1 check (Supabase MCP, dev, read-only): `get_shared_pattern` exists, `prosecdef = true`, executable by `anon` and `authenticated`; `patterns` has `share_enabled boolean`, `share_token text`, `show_notes boolean`.
- Planning Q&A on 2026-12-20 replaced the earlier spec: D2 (off retires the link), D3 (confirm on off), D11 (no `0002` migration; the token is made in the Server Action) and D12 (not optimistic) change what the old spec said. The PRD is updated in this task (Files → Docs).
- `Editor.tsx` (004/005) and `EditorPage.tsx`/`EditorHeader.tsx`/`page.tsx` (006) are edited on purpose and listed under Files.
- Known e2e caveat from 006 Notes: `dashboard.spec.ts` deletes all of user A's patterns in `beforeEach`. Don't run it in parallel with `share.spec.ts`, or use `--workers=1`.

### Implementation notes (2026-12-20)
- **Deviation, owner-approved (2026-12-20): `components/editor/SaveIndicator.tsx` (006's file), layout-only.** With Share in row 2, "Not saved + Retry" overlapped Export at 390 px and 360 px. Measured at 360 px: the status cell was 114 px, but icon + "Not saved" + Retry needed 160 px. The status text couldn't truncate, so AC 1 ("the status text truncates first") was impossible without touching that file. Change: each status text is in a `truncate` span, the icons and Retry are `shrink-0`, and nothing else changed (`SaveIndicator.test.tsx` passes unchanged). In 007's own files, Share uses `px-3` below `sm`, and the header gap is `gap-x-1.5` below `sm` (`gap-x-2` from `sm`). Result at 360 px in the error state: red icon + Retry + Export + Share, with no overlap and no overflow. At 390 px, the text shows as "Not s…". Covered by e2e test 10 in `share.spec.ts` (saved / saving / error at 390 and 360 px, 915×412 and desktop).
- **Deviation from D10's wording (same goal): `ActionBar`, `Toolbar` and `SelectionBar` load as one dynamic unit, the new `components/editor/EditorBar.tsx`.** `next/dynamic` with SSR on and no `loading` adds no Suspense boundary (see `next/dist/shared/lib/lazy-dynamic/loadable.js`). So a lazy part first rendered *after* mount suspends up to the page's `<Suspense>`. With `SelectionBar` as its own dynamic import, the first table tap replaced the whole editor with "Loading…" and tore down the Konva stage. The desktop e2e caught this as a flake, and it would also be a visible flash in production. `EditorBar` renders on mount in edit mode, so switching between Toolbar and SelectionBar never suspends. `TableSheet`, `AreaDialog`, `DeleteObjectDialog` and `RotateHint` are still separate `next/dynamic` imports: they all render (closed) on mount in edit mode. None of these render in `readOnly`. `Editor.tsx`'s comment explains the rule: a dynamic part must render on mount.
- `Editor.test.tsx`: `next/dynamic` is mocked with `React.lazy` (the real loaders run), `./EditorCanvas` is stubbed directly, and `beforeAll` waits for every loader, so no test depends on run order. Test 25 counts `TableSheet` mounts through a wrapper mock (0 in readOnly).
- **`generateMetadata` with Cache Components needed no special structure.** The page already has dynamic content inside `<Suspense>` (`connection()` + the RPC), so the metadata streams with it (docs: "If other parts also defer to request time"). One React `cache()`d `loadShared(token)` serves both `generateMetadata` and the page. The build shows `/v/[token]` as ◐ Partial Prerender with no blocking-route error.
- **noindex:** `app/v/layout.tsx` gives `<meta name="robots" content="noindex, nofollow">` on the viewer and on not-found output. On not-found pages, Next also injects its own `noindex` tag(s), so e2e test 8 asserts that ours is present rather than that it is the only one.
- **Bundle check (step 10):** after `pnpm build`, these strings appear only in separate lazy chunks, never in `/v/[token]`'s eager chunks (`entryJSFiles` in its client reference manifest): `tpm.rotateHintDismissed` (RotateHint), `[--footer-h:calc(6rem` and `enterKeyHint` (TableSheet/AddGuestRow), `(max-height:500px)]:order-first` (ActionBar) and `editor.area.noSpace")` (AreaDialog). At runtime under `next start`, a viewer page (load + Zoom in) requested 15 chunks, and none contains those strings. `doc-json` and `__konva` appear nowhere in `.next/static`.
- **Share sheet details:** the visible link hint doubles as the Drawer's description, so the text appears once. The confirm dialog is a private `ShareConfirm` inside `ShareDialog.tsx` (Cancel has the default focus, like `DeleteObjectDialog`). While an action runs, the switches, Copy, Share… and Generate are disabled, but **Close stays enabled** so a hung request can't trap the user. The result still lands in `EditorPage`'s state.
- Success toasts use `toast.success`, errors `toast.error`. "Couldn't copy…" is an error toast.
- `ShareResult`/`ShareError` types are exported from `share-actions.ts` (types only, allowed in a `'use server'` file). `newShareToken()` uses `btoa` + `+/` → `-_`. 18 bytes always give 24 chars with no padding.
- `e2e/helpers/patterns.ts` gained `seedDocAs(user, id, doc)`. `share.spec.ts` uses a per-project venue title, deletes its venues in `afterEach`, and adds **test 10** (header layout per save state), which the spec didn't list but AC 1 needs.
- **For 009:** `/v/[token]` is dynamic per request (no caching), and `proxy.ts` runs on it (session refresh only, no redirect). The viewer needs no new env var. In production, `DevTestHooks` renders nothing on the viewer either.

## Review (2026-12-20)
Reviewed commits `9204c71..bf6be0e` on `task/007-sharing-viewer`. Checks run: `pnpm typecheck` (exit 0), `pnpm lint` (exit 0), `pnpm test` (33 files, 441 tests, all pass; 007's own files: 7 files, 78 tests, all pass), read-only Supabase MCP queries on dev, and one throwaway `scripts/verify.ts` (deleted). Playwright and `pnpm build` were not run (outside the reviewer's fast checks).

| AC | Verdict | Evidence / reason |
|---|---|---|
| 1 | MANUAL | Header layout is visual. `e2e/share.spec.ts` test 10 covers it but was not run. Manual QA 2. |
| 2 | MANUAL | `ShareButton.test.tsx` passes for `status='pending'` (flush first; `false` → warning; `true` → no warning), and `ShareDialog.test.tsx` "shows the unsaved warning only when asked" passes. The *failed*-save state (`status='error'`) has no unit test. Manual QA 3. |
| 3 | PASS | `ShareDialog.test.tsx`: "off: unchecked switch with its hint, and nothing else", "turning on waits for the server: disabled while pending, link only after success", "a failed turn-on shows the error and stays off". |
| 4 | PASS | `ShareDialog.test.tsx`: "Copy writes the URL and toasts; a rejected write selects the link and explains", "Copy without a clipboard API shows the fallback", "on: … Share… only with navigator.share", "Share… passes the title and URL; a closed share sheet stays silent". Real-phone clipboard/share sheet stays in post-deploy QA (owner preference). |
| 5 | MANUAL | Confirmation is unit-tested ("turning off asks first…"). `share-actions.test.ts` "setSharing(false) … replaces the token in the same update (D2)" passes. SQL: `get_shared_pattern(token)` returns `null` for all 3 dev rows (all `share_enabled=false`). The rendered not-found text and the new link working need a browser. Manual QA 6. |
| 6 | MANUAL | Confirmation is unit-tested ("Generate new link asks first…"), and "regenerateLink sends only a new valid token, different each call" passes. SQL: an unknown token returns `null`. The old link dying and the new one working need a browser. Manual QA 5. |
| 7 | MANUAL | The dev `get_shared_pattern` is `SECURITY DEFINER`, executable by `anon`/`authenticated`, and strips `guests[*].note` when `show_notes` is false (definition read via MCP). No shared row exists in dev, so the stripping could not be executed against data. HTML/RSC/network/download absence needs a browser (e2e tests 2–4 not run). Default `false` confirmed by the column default. Manual QA 4, 7. |
| 8 | MANUAL | Needs a signed-out browser at three viewports. Manual QA 4, 9. |
| 9 | MANUAL | `TableGuestsSheet.test.tsx` (title with/without name, `<ol>` in entry order, note only where present, 0/1/4 counts) and `Editor.test.tsx` "calls onTableTap on the first tap in readOnly" pass. The tap → sheet wiring in `ViewerPage` has no unit test. Manual QA 4. |
| 10 | MANUAL | Per-load freshness needs an edit plus a reload. Manual QA 8. |
| 11 | MANUAL | **Verified:** a malformed token makes no DB call. `scripts/verify.ts` stubbed `fetch` and called `generateMetadata` with `not-a-token`, 23 chars, `…+`, `a/b` and `""`: 0 fetch calls, title "Table Pattern Maker", and no `cookies()` error (so `createClient` was never reached). SQL: unknown and turned-off tokens return `null`. The single not-found text on screen needs a browser. Manual QA 5–7, 10. |
| 12 | MANUAL | The `<meta name="robots">` tag and the document title need a browser (e2e test 2/8 not run). The `generateMetadata` fallback title was verified above. Manual QA 4, 10. |
| 13 | PASS | `grep "from("` under `app/v` and `components/viewer`: no hits. The only `rpc(` in `app/components/lib` is `get_shared_pattern` in `app/v/[token]/page.tsx`. `grep -i service_role/serviceRole` over `*.ts,*.tsx,.env*` (excluding `node_modules`/`.next`): no hits. SQL: `anon` has no `select`/`update` on `patterns`. |
| 14 | PASS | `share-actions.test.ts`: auth for all three with no `from()`; malformed id → `notFound` and non-boolean → `invalid` with no DB call; exact update payloads; 0 rows → `notFound`; DB error → `server`. No action takes a token argument. SQL: RLS on, update policy `USING/CHECK owner_id = auth.uid()`; a simulated other `authenticated` user (`begin read only; set local role authenticated; jwt sub = …0001`) sees 0 rows, so their update matches 0 rows → `notFound`. |
| 15 | NOT VERIFIED | The D10 part passes: `Editor.test.tsx` "D10: edit mode loads the toolbar; readOnly never renders the edit-only parts" (0 `TableSheet` mounts in readOnly). The regression e2e specs (`editor`, `guests`, `export`, `autosave`) are outside the reviewer's allowed checks and were not run. The implementer's bundle-check result was not re-run (needs `pnpm build`). Manual QA 1. |
| 16 | PASS | `git diff --stat 9204c71 HEAD -- package.json pnpm-lock.yaml supabase/`: empty. Supabase `list_migrations` shows nothing new. Scan of the new `.tsx` files for literal JSX text or `aria-label`/`title`/`placeholder` strings: no user-facing literal. All new keys exist in `lib/i18n/en.ts`, and `pnpm typecheck` passes with typed `MessageKey`s. |

### Confirmed defects
None.

### Uncertainties (not resolved; for the human to judge)
- **Close stays enabled while an action is pending.** The spec's Included behavior says "every control in the sheet is disabled". The implementer kept Close enabled on purpose (Implementation notes) so a hung request can't trap the user, but this deviation is not marked owner-approved. No AC covers it.
- **`SaveIndicator.tsx` (006's file) was changed.** Notes record it as owner-approved and layout-only, and `SaveIndicator.test.tsx` passes unchanged. The approval itself can't be verified from the repo.
- **Bare `/v` (no token)** has no page, so it falls to the root 404. Whether the `/v` layout's `noindex` applies there wasn't checked. AC 12 says `/v/*`, and Next adds its own `noindex` to 404s (Notes), so this is likely moot.
- During the review, the task file was briefly renamed to `.DONE.md` outside this review session and then back to `.TODO.md`. Its contents were identical to the commit.

## Manual QA
Setup: `pnpm dev`. In a normal window, sign in as the creator and create a venue titled e.g. "QA Wedding" whose table 1 is named "Family" with guests Ana (note "vegetarian") and Marko, plus an empty table 2. Use a **private/incognito window** (no cookies) as the viewer.

1. **Regression e2e (AC 15, also covers 1/5–12):** run `pnpm exec playwright test e2e/share.spec.ts e2e/editor.spec.ts e2e/guests.spec.ts e2e/export.spec.ts e2e/autosave.spec.ts --workers=1` (not in parallel with `dashboard.spec.ts`). Expected: all pass on all three projects.
2. **Header (AC 1):** in DevTools device mode at 360×800, 390×844, 915×412 and a 1280-wide desktop, open the venue in the editor and check three states: (a) "Saved"; (b) make an edit and look while "Saving…" shows; (c) DevTools Network → Offline, make an edit, wait for "Not saved" + Retry. Expected in every case: Share (icon + "Share") sits right after Export, is 44 px tall, the header doesn't wrap and has no horizontal scrollbar, and only the status text truncates. Export, Share and Retry keep their labels. Go back Online afterwards.
3. **Save first (AC 2):** (a) Online: drag a table and tap Share at once. Expected: Share shows a spinner and is disabled until "Saved", then the sheet opens with **no** warning. (b) Offline: make an edit, wait for "Not saved", and tap Share. Expected: a spinner, then the sheet opens with "Your latest changes aren't saved yet, so viewers won't see them." Go back Online.
4. **Turn on + viewer, notes off (AC 3, 7, 8, 9, 12):** open Share. Expected: only the "Link sharing" switch (off) and its hint. Flip it on: a spinner shows on the switch, then the Link field, Copy link, "Show notes to viewers" (off) and Generate new link appear. Tap **Copy link**: toast "Link copied". Paste the link into the incognito window. Expected: the venue title, a canvas with working pan/pinch and +/−/Fit, and Export. No Share, toolbar, Rotate/Delete, sign-in button or save status. The tab title is "QA Wedding – Table Pattern Maker". View source contains `<meta name="robots" content="noindex, nofollow"/>`. Tap table 1: the sheet shows "Table 1 · Family", 1. Ana, 2. Marko, "2 guests", and **no** "vegetarian". Tap table 2: "No guests at this table yet." With DevTools Network open (Preserve log, reload), search all responses for "vegetarian": no matches. View source: no "vegetarian". Export → Excel: the file has Ana and no "vegetarian".
5. **Generate new link (AC 6, 11):** in the creator's sheet, tap Generate new link → Cancel. Expected: the link is unchanged. Tap it again → "Make new link". Expected: toast "New link ready…", and the Link field shows a different URL. In incognito, reload the **old** link: "This link is off or doesn't exist." + "Ask the person who sent it for a new link.", with no sign-in button and no link into the app. Open the **new** link: the venue shows.
6. **Turn off / on (AC 5, 11):** flip Link sharing off → Cancel. Expected: still on, same link. Flip it off → "Turn off". Expected: toast "Link turned off", and the link controls disappear. Incognito, reload the last link: the same not-found text as step 5. Flip sharing on again: the link differs from every earlier one, and it opens the venue in incognito.
7. **Notes on (AC 7):** turn on "Show notes to viewers". Expected: the switch is visible only while the link is on. Incognito, reload, tap table 1: "vegetarian" shows under Ana. Export → Excel: it contains "vegetarian". Turn notes off again, reload, and "vegetarian" is gone. Turn the link off: the notes switch disappears, and turning the link back on shows it with the value it had.
8. **Freshness (AC 10):** with the incognito viewer open, add guest "Jovan" to table 2 in the editor and wait for "Saved". Expected: the viewer does **not** change by itself. After a reload, table 2 shows Jovan.
9. **Viewer viewports (AC 8):** in incognito device mode at 390×844 and 915×412, open the link. Expected: no horizontal scroll, the header is one row (title truncates, Export keeps its label), +/−/Fit work, and the guest sheet opens as a bottom sheet (portrait) or side panel (short landscape).
10. **Bad tokens (AC 11, 12):** in incognito, open `/v/not-a-token` and `/v/AAAAAAAAAAAAAAAAAAAAAAAA`. Expected: both show exactly "This link is off or doesn't exist." + the hint, no sign-in button, the tab title "Table Pattern Maker", and a `noindex` robots meta tag in the source.

### QA result (owner, 2026-12-21)
- Step 1: the Playwright run passed. Exactly 2 tests were skipped, as expected: `share.spec.ts` test 9 is mobile-only and skips itself in `mobile-landscape` and `desktop`. This also verifies AC 15's regression specs.
- Steps 2–10: all passed.
- Owner-approved: **Close stays enabled while a share action is pending** (deviation from "every control in the sheet is disabled"), so a slow or stuck request can't trap the user in the sheet. The server still finishes the change.
- Owner-confirmed: the layout-only `SaveIndicator.tsx` change (006's file) was approved.
- Bare `/v` (no token): no action needed. No link points there, and Next adds its own `noindex` to not-found pages.
