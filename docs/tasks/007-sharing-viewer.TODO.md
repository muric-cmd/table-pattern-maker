# 007: Sharing + public viewer

**Goal:** The creator can share, unshare and regenerate a link and choose whether notes are visible. Anyone with the link can see the layout, tap tables to see guests, and download the list, with no account.
**Depends on:** 002, 006, 008 · **Parallel with:** — · **PRD refs:** FR-16, FR-17, FR-18, FR-21, NFR-04

## Read first
- `docs/PRD.md` §4 (FR-16…FR-18, FR-21), §6 (RPC), §8
- `supabase/migrations/0001_patterns.sql` (`get_shared_pattern`)
- `node_modules/next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md`
- `node_modules/next/dist/docs/app/getting-started/metadata-and-og-images.md` (robots noindex)
- `node_modules/next/dist/docs/app/guides/data-security.md`

## Files
- `components/share/ShareDialog.tsx`
- `app/patterns/[id]/share-actions.ts` (`'use server'`: `setSharing(id, enabled)`, `setShowNotes(id, show)`, `regenerateLink(id)`)
- `components/editor/EditorPage.tsx` / `EditorHeader.tsx` (add the Share button to the editor header, next to Export; 006 leaves no stub. The header layout is in 006 D7)
- `app/v/[token]/page.tsx`, `app/v/[token]/not-found.tsx`
- `components/viewer/ViewerPage.tsx` (client), `components/viewer/TableGuestsSheet.tsx`
- `e2e/share.spec.ts`
- `lib/i18n/en.ts` (keys)

## Spec
**ShareDialog** (from the editor header):
1. Switch **"Link sharing"**, with the description "Anyone with the link can see the layout and guest names." It calls `setSharing`.
2. When sharing is on, show a read-only input with `${origin}/v/${share_token}`, a big **Copy link** button (`navigator.clipboard.writeText`, then the toast "Link copied"), and a **Share…** button only when `navigator.share` exists.
3. Switch **"Show notes to viewers"** (default off), which calls `setShowNotes`.
4. **"Generate new link"** opens an AlertDialog: "The old link will stop working. Continue?". On confirm it calls `regenerateLink`, which sets `share_token` to a new random value generated **in SQL** (`update ... set share_token = translate(encode(extensions.gen_random_bytes(18),'base64'),'+/','-_')`, done through a small `security invoker` SQL function `regenerate_share_token(p_id uuid)` added in `supabase/migrations/0002_regenerate_token.sql`. RLS still applies). The dialog shows the new link.

All three actions call `getUser()`, update with RLS, and return the new state. The UI updates optimistically and reverts with a toast on failure.

**Viewer `/v/[token]`** (Server Component):
- `const { token } = await params`. Create an anon/server client and call `rpc('get_shared_pattern', { p_token: token })`. If the result is null, call `notFound()`. The not-found page says "This link is off or doesn't exist." and has no sign-in pressure.
- `export const metadata = { robots: { index: false, follow: false } }`. The title is the pattern title.
- `ViewerPage`:
  - The header shows the title and `ExportButton` (`components/export/ExportButton.tsx`) with `doc`, `title` and `includeNotes={show_notes}`. The doc is already stripped by SQL; `includeNotes` only controls formatting.
  - The body is `<Editor doc={doc} readOnly onTableTap={open} />` (pan, zoom and Fit work).
- `TableGuestsSheet`: a Drawer titled "Table {n} · {name}" with a numbered list of guests (note below the name, muted, only if it exists in the data) and "{n} guests".
- No editing controls, no sign-in prompts, no autosave.

## Out of scope
Password-protected links, expiry dates, view counts, comments, viewers searching for their own name.

## Tests to write first
- `e2e/share.spec.ts` (mobile):
  1. As A, create a pattern with 2 tables, and give Ana the note "vegetarian". Open Share, turn sharing on, copy the link (read it from the input).
  2. New browser context (no cookies): open the link → the layout is visible → tap table 1 → "Ana" is visible and "vegetarian" is **not** in the page HTML.
  3. Viewer downloads the **.xlsx** (Export → Excel file, `page.waitForEvent('download')`), and its cells have no "vegetarian" (read it with `readXlsx` from `lib/export/readback.test-utils.ts`, from 008).
  4. As A, turn "Show notes" on → the viewer reloads → "vegetarian" is visible and appears in the .xlsx.
  5. As A, regenerate the link → the old link shows the not-found text and the new one works.
  6. As A, turn sharing off → the new link shows the not-found text.
- Unit: the ShareDialog renders the link only when sharing is enabled.

## Acceptance criteria
- [ ] Notes are never present in the viewer's network responses when hidden (check the RSC payload in the test via `page.content()` and the response bodies).
- [ ] The viewer works on mobile portrait and landscape without an account.
- [ ] The viewer route doesn't import the Supabase browser auth UI or the toolbar code (it uses Editor readOnly only).

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/share.spec.ts`

## Manual steps (human)
Run `0002_regenerate_token.sql` in the Supabase SQL editor (prod and dev projects).
