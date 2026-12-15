# 005: Table & guests sheet

**Goal:** In the editor, opening a table shows a sheet where the creator edits the table's number and name and types in guests (name + optional note) as fast as possible: type a name, press Enter, type the next one.
**Depends on:** 001 (DONE), 004 (DONE) · **Parallel with:** 003 (DONE), 008 · **PRD refs:** FR-13, FR-14, NFR-01, NFR-02, NFR-07

## Decisions (from the planning Q&A, 2026-12-15)
| # | Decision |
|---|---|
| D1 | **Opening:** unchanged from 004 D1. The first tap selects a table, a **second tap on the selected table** opens the sheet. There is **no** "Guests" button. The owner re-confirmed this exception to the "visible button for every gesture" rule. |
| D2 | **Add row = name only.** The add row has one name field + **Add**. A note is added afterwards, in the guest's row (D5/D9). |
| D3 | **Chat-style layout:** the table fields are at the top, the guest list (entry order, numbered 1, 2, 3…) scrolls in the middle, and the add row is **pinned at the bottom** of the sheet, right above the keyboard. Each new guest appears just above the add row, and the list scrolls to it. |
| D4 | **Autofocus only when the table has no guests.** Empty table → the add field gets focus on open. Table with guests → focus goes to the sheet's Done button (no keyboard), so the list is fully visible. |
| D5 | **Always-editable rows:** every guest row is a name input. Changes are saved when the field loses focus or on Enter. There is no per-row "Edit"/"Save" mode. |
| D6 | **Remove has no confirm.** Each row has a **Remove** button (icon + label). Tapping it removes the guest at once. Undo comes later (101). |
| D7 | **Table fields always visible at the top:** **Number** (numeric keypad) and **Name (optional)**, side by side. Saved on blur or Enter. |
| D8 | **Bad number:** a taken, blank, 0 or non-whole number keeps the **typed value** in the field with a red inline error ("Number 2 is already used" / "Use a whole number from 1 to 9999"). Nothing is saved. Closing the sheet drops the bad value, so the field shows the saved number next time. |
| D9 | **Row layout:** name input + Remove. The **note input appears under the name** while focus is anywhere in that row, and always when the guest already has a note. |
| D10 | **No table actions in the sheet.** No Rotate or Delete table. The table stays selected behind the sheet, so the 004 selection bar has them after the sheet closes. |
| D11 | **Closing saves what's valid:** closing the sheet (Done, swipe, backdrop tap, Escape) commits every pending valid change: the typed add-row name becomes a guest, and edited fields are saved. Invalid values (blank guest name, bad number) are dropped and the saved value stays. All of it is **one** `onChange` call. |
| D12 | **Short landscape = side panel.** At `(orientation: landscape) and (max-height: 500px)` (e.g. 915×412, the same query as 004 D5) the sheet slides in from the **right** edge at full height, `min(420px, 60vw)` wide. Portrait phones and desktop get a bottom sheet (desktop: centred, max width 32rem). The content is the same. |

Decided by the planner (not asked; the owner can override in review):
- **Duplicate guest names are allowed** (two "Ana"s are real). There is no warning.
- **Note input** is a single-line `Input` (max 200), not a `Textarea`, so Enter saves it like every other field in the sheet.
- **Clearing a guest's name** and leaving the field puts the saved name back and shows the toast "A guest needs a name. Tap Remove to delete them." (rejections never fail silently).
- **Enter in the add field with a blank name does nothing.** Nothing was attempted, so there is no toast.

## Read first
- `docs/PRD.md` §4 (FR-13, FR-14), §5, §6
- `docs/tasks/004-canvas-editor.DONE.md`: D1, "Notes for other tasks" and the implementation Notes (`useCommit`, no-op commits, toast position)
- The code in `lib/pattern/ops.ts` (`addGuest`, `editGuest`, `removeGuest`, `updateTable`), `guards.ts` (`canAddGuest`), `numbering.ts` (`isNumberTaken`, `isValidTableNumber`), `schema.ts` (`LIMITS`), `id.ts` (`newId`)
- `components/editor/Editor.tsx`, `useCommit.ts`, `components/ui/drawer.tsx`
- `components/ui/drawer.tsx` is **Base UI's Drawer** (`@base-ui/react/drawer`, v1.9.0), **not** vaul. Read https://base-ui.com/react/components/drawer.md, especially the "Virtual keyboard aware" section (`Drawer.VirtualKeyboardProvider`, `--drawer-keyboard-inset`, the sticky-footer demo CSS), `swipeDirection`, `data-base-ui-swipe-ignore`, and `initialFocus`/`finalFocus` on the Popup.

## Included behaviour

### Opening and closing
- **Edit mode only.** On the second tap of a selected table (D1), `Editor` opens `TableSheet` for that table **and** still calls `onTableTap(tableId)` (the 004 dev page and E2E 6 rely on it). In readOnly, `Editor` never opens the sheet. It only calls `onTableTap`, and 007 has its own viewer sheet.
- The sheet reads the table from `doc` by id on every render, so the canvas behind it (number, name, "👤 n") updates live.
- If the table disappears from `doc` while the sheet is open (e.g. a later undo), the sheet closes without saving anything.
- Close via: the **Done** button in the header (icon + label, ≥ 44 px), swipe (down for the bottom sheet, right for the side panel), a backdrop tap, or Escape. Every way of closing runs the D11 flush first.
- After closing, the table is still selected (the bar shows Rotate/Delete/Done from 004).

### Header
- The title shows the **saved** values: "Table {number}" or "Table {number} · {name}". A hidden `DrawerDescription` gives screen readers "Edit the table and type in its guests."
- The guest count: "{n} guests" / "1 guest" / "No guests yet".

### Table fields (D7, D8)
- **Number:** `Input type="text" inputMode="numeric" pattern="[0-9]*"`, about 6 characters wide. Use type `text`, not `number`, because `number` accepts "e" and "-" and changes on scroll.
  - On blur or Enter: if the value is unchanged, do nothing. If it isn't a valid number (`isValidTableNumber` from 001) → show the inline error "Use a whole number from 1 to 9999". If it's taken (`isNumberTaken` from 001) → show "Number {n} is already used". Otherwise dispatch `updateTable {id, number}`.
  - The error text is red **and** starts with a warning icon (colour is never the only signal). The input gets `aria-invalid` and `aria-describedby` pointing at the error. The typed value stays until it's fixed or the sheet closes (D8).
- **Name (optional):** `Input`, `maxLength` 40. On blur or Enter, if the trimmed value changed, dispatch `updateTable {id, name}`. An empty name removes it (001 drops blank optional text).

### Guest list (D3, D5, D6, D9)
- Guests in entry order, each with its position number (1., 2., …).
- **`GuestRow`:** name `Input` (`maxLength` 80, `aria-label` "Guest {i} name") + **Remove** button (icon + "Remove", ≥ 44 px).
  - The note `Input` (`maxLength` 200, placeholder "Note (optional), e.g. vegetarian", `aria-label` "Guest {i} note") is shown under the name while focus is inside the row (moving focus between the name, the note and Remove keeps it open) **or** when the guest has a saved note.
  - Name on blur or Enter: unchanged → nothing. Blank → put the saved name back + the toast "A guest needs a name. Tap Remove to delete them." Otherwise dispatch `editGuest {tableId, guestId, name}`.
  - Note on blur or Enter: unchanged → nothing. Otherwise dispatch `editGuest {tableId, guestId, note}`. An empty note removes it (001 drops it).
  - Enter in a row field saves it and blurs it (the keyboard may close). It does not jump to another field.
  - Remove dispatches `removeGuest` at once (D6). Focus then moves to the next row's name, or to the add field if it was the last row.
- An empty list shows "No guests yet. Type a name below." in muted text.

### Add row (D2, D3, D4)
- Pinned at the bottom of the sheet (outside the scroll area): a `<form>` with a name `Input` (placeholder "Type a name", `maxLength` 80, `enterKeyHint="enter"`, `autoComplete="off"`, `autoCapitalize="words"`) + an **Add** button (icon + "Add", `type="submit"`).
- Submit (Enter or Add): trim. Blank → nothing. Otherwise create `guestId = newId()` and dispatch `{ type: "addGuest", tableId, guest: { id: guestId, name } }`. Then clear the field, **keep the focus in it** (the keyboard stays up), and scroll the list so the new guest is visible.
- The Add button must not steal focus: `onPointerDown` → `preventDefault()`, so tapping Add on a phone doesn't close the keyboard.
- **At 50 guests** (`canAddGuest` from 001 is false): the field and Add are disabled and the add row shows "Max 50 guests per table". If the reducer still rejects an add, show that same text as a toast.

### Keyboard and sizing
- The bottom sheet is at most 85 % of the **visible** viewport height. Only the guest list scrolls; the header/table fields stay on top and the add row stays at the bottom.
- When the on-screen keyboard opens, the focused field and the add row stay visible above the keyboard (Base UI's `VirtualKeyboardProvider`, see Architecture).
- **All sheet inputs are 16 px text and ≥ 44 px tall.** The shadcn `Input` is `h-9` (36 px) and `md:text-sm` (14 px from 768 px wide, which includes a phone in landscape). Under 16 px, iOS Safari zooms in on focus, and Base UI pauses its keyboard handling while the page is zoomed. Use `className="h-11 text-base"` on the sheet's inputs (don't change `components/ui/input.tsx`).

### Feedback and limits
- Every change goes through `editorReducer` via the Editor's commit. A rejected action shows a toast and doesn't call `onChange`.
- Rejection toasts: guest limit → "Max 50 guests per table". Anything else → "Couldn't save that" (not 004's default "No room there", which is about placement). Pass the key as `commit`'s `rejection` argument.

### i18n keys (`lib/i18n/en.ts`)
`sheet.title` "Table {number}" · `sheet.titleNamed` "Table {number} · {name}" · `sheet.description` "Edit the table and type in its guests." · `sheet.number` "Number" · `sheet.name` "Name (optional)" · `sheet.numberTaken` "Number {n} is already used" · `sheet.numberInvalid` "Use a whole number from 1 to 9999" · `sheet.guestCount` "{n} guests" · `sheet.guestCountOne` "1 guest" · `sheet.noGuests` "No guests yet" · `sheet.empty` "No guests yet. Type a name below." · `sheet.addPlaceholder` "Type a name" · `sheet.add` "Add" · `sheet.guestName` "Guest {i} name" · `sheet.guestNote` "Guest {i} note" · `sheet.notePlaceholder` "Note (optional), e.g. vegetarian" · `sheet.remove` "Remove" · `sheet.maxGuests` "Max 50 guests per table" · `sheet.nameRequired` "A guest needs a name. Tap Remove to delete them." · `sheet.saveFailed` "Couldn't save that". Reuse `editor.done` "Done". Implementers may adjust the key names, but the wording above is agreed.

## Excluded behaviour (out of scope)
- A "Guests" button in the selection bar (D1). Rotate/Delete table inside the sheet (D10).
- Opening the sheet in readOnly (007 builds the viewer's own sheet).
- Moving guests between tables, drag-and-drop or reordering guests, sorting, search, **bulk paste of many names**, duplicate-name warnings, capacity/seats, guest master list, RSVP: everything in PRD §3.3.
- Undo/redo or an "Undo" toast for Remove (101). Persistence/autosave (006). Serbian (102).
- Editor UX/visual polish of the 004 canvas (deliberately deferred until after the MVP).
- Changing `lib/pattern/*` (001 owns it). If the API seems to be missing something, STOP and ask.
- Changing `app/layout.tsx` or the global viewport meta (`interactive-widget`). The keyboard is handled inside the sheet.

## Architecture & design decisions
- **Rules only in 001.** Number validity and uniqueness (`isValidTableNumber`, `isNumberTaken`), the guest limit (`canAddGuest`, `LIMITS`), trimming and blank-dropping (the reducer) all come from `lib/pattern/*`. The sheet only calls them to choose the **message**. The reducer is the final authority.
- **Controlled, through the Editor's commit.** `TableSheet` gets `{ table, open, onClose, commit, commitMany }` from `Editor`. It never calls `onChange` itself.
- **Drafts are lifted to `TableSheet`:** `{ number, name, newGuest, guests: Record<guestId, { name, note }> }` holds only fields the user has changed. A field's draft is dropped once it's saved or reverted. When `doc` changes from outside, fields without a draft simply show the doc values (derive from props; no syncing `useEffect`).
- **Pure draft → actions:** `lib/editor/sheetDrafts.ts` (UI logic, no React) has `fieldAction(table, field, value)` → `Action | { error: MessageKey } | null` (null = unchanged or blank add), and `flushActions(table, drafts)` → `Action[]` (valid, changed fields only). Blur/Enter uses `fieldAction`. Closing uses `flushActions`.
- **No-op actions are never dispatched.** `updateTable`/`editGuest` with the same values still return a **new** doc reference from 001, which would trigger autosave (006) and a history step (101). The sheet compares the trimmed value with the saved one and skips it.
- **`commitMany(actions)`** is added to `useCommit.ts`. It runs the reducer over the actions **in order on a local doc**, skips rejected ones (one toast each), and calls `onChange` **once** with the result. Needed because `commit` reads `doc` from its closure, so two `commit` calls in one event would overwrite each other. The D11 flush uses it, which also makes a close one undo step in 101.
- **Responsive direction:** `useShortLandscape()` (`useSyncExternalStore` + `matchMedia`, the 004 D5 query; server snapshot `false`) picks `swipeDirection` `"right"` or `"down"` and the matching classes on `DrawerContent`. Override the sizes through `className`/CSS variables.
- **Keyboard: use Base UI's `Drawer.VirtualKeyboardProvider` and don't write a custom hook** (checked 2026-12-15 in the installed v1.9.0 source and docs). It must sit **inside `Drawer.Root`, wrapping the content**. It uses the `Drawer.Viewport` that shadcn's `DrawerContent` already renders as its measuring root. While a drawer input has the keyboard up, it:
  - sets `--drawer-keyboard-inset` on the Viewport, from `visualViewport` and correct for both Android's `resizes-visual` and iOS;
  - scrolls the focused field into the visible band;
  - handles tap-to-focus so iOS opens the keyboard.
  - Add a one-line re-export `DrawerVirtualKeyboardProvider = DrawerPrimitive.VirtualKeyboardProvider` to `components/ui/drawer.tsx`. That is the only change to that file.
  - Lay out the popup as in the docs' sticky-footer demo: a fixed header, a scrolling body (`touch-auto overscroll-contain`), and a footer slot for the add row below it. On `:focus-within` the slot's min-height and the add row's bottom padding grow by `var(--drawer-keyboard-inset, 0px)`, with the add row switching to `position: fixed`.
  - **Always write the `0px` fallback**, because the variable is only set while the keyboard is aligned.
  - The layout viewport isn't resized, so 004's D9 auto-fit isn't triggered.
  - The docs describe the provider for bottom sheets only. In the D12 side panel, apply the same footer rule and check it on a phone (Manual steps).
- **Swipe vs. scrolling (checked in the source):**
  - A touch swipe that starts inside a scrollable element only closes the sheet when that element is at its start edge (scrolled to the top for `down`). Otherwise it scrolls the list.
  - In the side panel (`right`), vertical list scrolling is the cross axis, and Base UI arbitrates it.
  - Mouse drags inside `Drawer.Content` never swipe, so text selection works on desktop.
  - The chat-style list usually sits scrolled to the bottom, so a downward drag on it scrolls, and only a drag on the header, table fields or add row closes the sheet (and saves, D11).
  - No `data-base-ui-swipe-ignore` is needed.
- **Focus (NFR-07):**
  - Base UI's focus trap. `Drawer.Popup` (`DrawerContent`) takes `initialFocus` as a ref or a function: pass the add input's ref when the table has no guests, otherwise the Done button's ref (D4).
  - Leave `finalFocus` at its default.
  - The note-visibility "row has focus" state uses `onFocus`/`onBlur` with `relatedTarget` inside the row.
- **Components:** shadcn `Drawer`, `Input`, `Button`, `Label` only. Icons from `@hugeicons/react` + `@hugeicons/core-free-icons`. **No new dependencies.**

## Files
- `components/editor/TableSheet.tsx` (`'use client'`; Drawer shell, header, drafts, flush on close, D12 direction)
- `components/editor/TableFields.tsx` (Number + Name with inline errors)
- `components/editor/GuestRow.tsx` (name, note on focus, Remove)
- `components/editor/AddGuestRow.tsx` (pinned form, keep focus, 50 limit)
- `components/editor/useShortLandscape.ts`
- `components/ui/drawer.tsx` (only the one-line `DrawerVirtualKeyboardProvider` re-export)
- `lib/editor/sheetDrafts.ts`
- `components/editor/Editor.tsx` (sheet state: open on second tap in edit mode, close when the table is gone, pass `commit`/`commitMany`)
- `components/editor/useCommit.ts` (add `commitMany`)
- `lib/i18n/en.ts` (sheet keys)
- Tests: `lib/editor/sheetDrafts.test.ts`, `components/editor/TableSheet.test.tsx`, `components/editor/GuestRow.test.tsx`, additions to `components/editor/Editor.test.tsx`, a `useCommit` test for `commitMany` (new `components/editor/useCommit.test.ts`), `e2e/guests.spec.ts` (+ helpers in `e2e/helpers/canvas.ts` if needed)

## Prerequisites
- 001 and 004 are `.DONE.md` and on this branch's base (true: HEAD `9dbd4ce`, "004 task file renamed to .DONE").
- Branch `task/005-table-guests-sheet` exists and is checked out. Record `git rev-parse HEAD` in Notes before changing anything.
- shadcn `drawer`, `input`, `button`, `label` and `sonner` (top-center, from 004) exist. Nothing to install.
- `/dev/editor` (004) is the test page: `doc-json`, `tapped-table`, `window.__konva` (004 D12).

## Tests to write first
- **`lib/editor/sheetDrafts.test.ts`:** number "3" free → `updateTable`; taken → `{ error: "sheet.numberTaken" }`; "0", "", "2.5", "abc", "10000" → `{ error: "sheet.numberInvalid" }`; the same number → null. Name unchanged (also after trim) → null; "" on a named table → `updateTable { name: "" }`. Guest name blank → `{ error: "sheet.nameRequired" }`; unchanged → null. Note changed → `editGuest { note }`. `flushActions`: returns the add (with an id), table and guest changes in order and skips invalid and unchanged ones.
- **`components/editor/useCommit.test.ts`:** `commitMany` with two `addGuest`s calls `onChange` **once** with both guests. With one rejected action in the middle, the others still apply and one toast shows.
- **`components/editor/TableSheet.test.tsx`** (jsdom; render `TableSheet` with a spy `commit`/`commitMany` backed by the real reducer):
  - Type "Ana" + Enter → one `addGuest` with `{ id: <string>, name: "Ana" }` and no note key. The field is empty and still focused. Clicking Add does the same.
  - Blank Enter → nothing dispatched.
  - Empty table → the add field has focus on open. A table with guests → the Done button has focus.
  - The number field set to a taken number + blur → the inline error is visible, the typed value stays, nothing is dispatched. Fixing it → `updateTable` and the error disappears.
  - The name field unchanged + blur → nothing dispatched.
  - At 50 guests → the add field and Add are disabled and "Max 50 guests per table" is shown.
  - Close with "Marko" typed in the add field and a changed table name → `commitMany` called once with both actions. Close with a bad number → it isn't included.
  - The title shows "Table 3 · Family" from saved values (not from drafts).
- **`components/editor/GuestRow.test.tsx`:** the note input is hidden for a guest without a note, appears when the name gets focus, stays when focus moves to the note, and disappears when focus leaves the row. Always shown when the guest has a note. Editing the note + blur → `editGuest { note }`. Clearing the name + blur → the saved name is back + toast, nothing dispatched. Remove → `removeGuest`.
- **`components/editor/Editor.test.tsx` (additions):** the second tap on a selected table opens the sheet **and** calls `onTableTap`. In readOnly, a tap calls `onTableTap` and no sheet opens. Deleting the table from outside (re-render with a doc without it) closes the sheet.
- **`e2e/guests.spec.ts`** on `/dev/editor`, projects `mobile`, `mobile-landscape` and `desktop`:
  1. Add a round table, tap it twice → the sheet is visible with "Table 1" and the add field focused.
  2. Type "Ana" Enter "Marko" Enter "Jovan" Enter using only the keyboard → `doc-json` has the 3 guests in that order. The add field is still focused and empty.
  3. Focus Ana's name → the note input appears → type "vegetarian" + Enter → `doc-json` has `note: "vegetarian"` on Ana.
  4. Remove Jovan → 2 guests in `doc-json`.
  5. Type "Petar" in the add field and close with Done (no Enter) → `doc-json` has Petar (D11). The canvas table shows "👤 3" (read the Konva text node via `window.__konva`).
  6. Add a second table, open it, set its number to 1 → "Number 1 is already used" is visible and `doc-json` is unchanged. Close and reopen → the field shows the saved number.
  7. `mobile-landscape`: the sheet's bounding box touches the right edge and is taller than it is wide. `mobile`: it touches the bottom edge.

## Acceptance criteria
- [ ] Typing 10 guests needs no extra taps between names: name, Enter, name, Enter… and focus stays in the add field (unit + E2E).
- [ ] On a real phone the keyboard never hides the add field or the field being edited, in portrait and landscape (human check).
- [ ] All changes go through `editorReducer` (`commit`/`commitMany`). `TableSheet`, `TableFields`, `GuestRow` and `AddGuestRow` never call `onChange` and never re-implement number/limit rules (only call the 001 functions to pick messages).
- [ ] Unchanged fields never dispatch (no autosave or history noise).
- [ ] Closing the sheet in any way saves pending valid changes in exactly one `onChange` (D11) and drops invalid ones.
- [ ] D1–D12 behave as described at 390×844 portrait, 915×412 landscape (side panel) and desktop.
- [ ] Every button has an icon + text label and is ≥ 44 px. All text comes from `t()`. Errors use text + icon, not only red.
- [ ] Focus is trapped in the sheet, starts per D4, and every input has a label or `aria-label`.

## Implementation steps
1. Confirm 001/004 are `.DONE.md` and you're on `task/005-table-guests-sheet`. Write `git rev-parse HEAD` in Notes.
2. Read the "Read first" docs, especially Base UI Drawer (`swipeDirection`, `initialFocus`, keyboard behaviour).
3. Add the i18n keys.
4. Write the tests first (sheetDrafts, useCommit, TableSheet, GuestRow, Editor additions, e2e). Commit `test(005): ...`.
5. Build `lib/editor/sheetDrafts.ts` and `commitMany` until their tests pass.
6. Build `GuestRow`, `AddGuestRow`, `TableFields`, then `TableSheet` (drafts, flush on close, D4 focus). Get the unit tests green.
7. Add `useShortLandscape` (D12), wrap the sheet in `DrawerVirtualKeyboardProvider` with the sticky-footer CSS, and wire `TableSheet` into `Editor`.
8. Run `e2e/guests.spec.ts` on all three projects and `e2e/editor.spec.ts` (004 must stay green). Check 390×844, 915×412 and desktop by hand in the dev server.
9. Run the full DoD. Commit `feat(005): ...`. Write Notes (deviations, what Base UI does with the keyboard, anything 006/007/101 must know).

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/guests.spec.ts e2e/editor.spec.ts`

## Notes for other tasks (do not edit their files in 005)
- **006:** the sheet lives inside `Editor`, so the editor page needs nothing extra. One sheet close = one `onChange`. Every other sheet change is one `onChange` per blur/Enter/Add/Remove.
- **007:** `TableSheet` is edit-only. The viewer builds `TableGuestsSheet`. It can reuse `useShortLandscape` and the same Drawer sizing for a consistent look. It has no inputs, so it doesn't need the keyboard provider.
- **101:** text fields commit once per blur/Enter (never per keystroke), and a sheet close is a single `commitMany` → one history step. Undo while the sheet is open can remove the table → the sheet closes (already handled).

## Manual steps (human)
Run `pnpm dev -H 0.0.0.0` and open `http://<PC-LAN-IP>:3000/dev/editor` on your phone. Add a table, tap it twice, and type 10 guests quickly using only the keyboard's Enter key. Check that the keyboard never closes between names and never covers the add field. Add a note to one guest, remove one, rename the table, try a taken number, then type a name and close without Enter. Repeat in landscape (side panel). Check that Enter (`enterKeyHint="enter"`) doesn't close the keyboard on your phone. If it does, write it down for the Notes.

## Notes
- **Starting Git revision (implementation):** `9dbd4ce1ed3fb0b723d367402579df48f849740a` on `task/005-table-guests-sheet`.
- Plan refinement (2026-12-15): decisions D1–D12 above replace the earlier draft of this spec. Changes from the draft: chat-style bottom add row instead of a sticky top one; always-editable rows instead of tap-to-expand; note on focus instead of a Textarea in an expanded row; the bad-number value stays instead of reverting at once; no Rotate/Delete footer; save-on-close; side panel in short landscape.
- **Owner-accepted UX exception (still in force):** the sheet opens only on a second tap of the selected table (D1), with no button. Reviewers should not count it as a FAIL.
- **Risk check (2026-12-15, desk research on the installed `@base-ui/react` 1.9.0 source + base-ui.com docs; no real phone yet):**
  1. **Keyboard covering the sheet:** solved by Base UI's `Drawer.VirtualKeyboardProvider` (see Architecture), so no custom `visualViewport` hook is needed. Found along the way: shadcn `Input` is 36 px tall and 14 px text from 768 px wide. On iOS that triggers zoom-on-focus in landscape, which pauses Base UI's keyboard handling. Hence the `h-11 text-base` rule. **Still needs a phone:** the side panel (D12), which the docs don't cover for the keyboard.
  2. **Swipe vs. list scrolling:** solved by Base UI. A swipe closes only from a scroll container at its top edge; otherwise it scrolls. Mouse drags inside the content never swipe. Nothing extra to build.
  3. **`enterKeyHint`:** unresolved. The HTML spec only sets the key's **label**; whether the keyboard closes is up to the keyboard app. "done" is the label most likely to close it, so the plan keeps `enterKeyHint="enter"`. The submit handler also keeps focus in the field (it never blurs). **Deferred by the owner (2026-12-15):** most users will use the app on a desktop, so this phone check isn't a pre-build test and doesn't block 005. Check it during the normal Manual QA phone pass.

### Implementation notes (2026-12-15)
**Deviations and new assumptions**
- **`doc` is an argument of the draft logic:** `fieldAction(doc, table, field, value)` and `flushActions(doc, table, drafts)`. `isNumberTaken` and `canAddGuest` (001) need the whole doc, so the spec's `fieldAction(table, field, value)` couldn't pick the "taken" message. For the same reason `TableSheet` also gets `doc` (props: `{ doc, table, open, onClose, commit, commitMany }`). `table` is `null` once the table is gone.
- **`useCommit` returns `{ commit, commitMany }`** (it used to return `commit` alone). `commitMany(actions, rejection?)` takes an optional `rejection(action, docAtThatStep) → MessageKey`. The sheet passes `rejectionKey` from `sheetDrafts.ts`: "Max 50 guests per table" for an add on a full table, otherwise "Couldn't save that".
- **Extra file:** `components/editor/sheetShared.ts` holds the `SheetApi` type (`doc`, `table`, `commit`, `isClosing`), the input class `h-11 text-base md:text-base`, and `blurOnEnter`. `md:text-base` is needed because the shadcn Input has `md:text-sm`. Extra helpers in `sheetDrafts.ts`: `readDraft`/`setDraft`/`dropDraft`, `isFieldError`, `rejectionKey`.
- **The note opens only from the name or note (D9 detail, found by E2E):** focus on Remove keeps an open note visible but doesn't open it. Before this fix, Remove's pointerdown opened the note, the bottom sheet (bottom-anchored, auto height) grew upward, and the button moved out from under the pointer, so the click never landed. A unit test covers it.
- **E2E 7 vs D12 at 915×412:** D12's width `min(420px, 60vw)` is 420 px, but the full height is only 412 px, so "taller than it is wide" can't be true. I kept D12 and the spec now checks: touches the right edge, full height, width ≤ 420 and < half the viewport. **Owner:** if you wanted a narrower panel, say so.
- **Number error clears while typing** (same as AreaDialog), and the check runs again on the next blur/Enter. The typed value stays until it's fixed or the sheet closes (D8).
- **Sizing:** the popup has `--drawer-inset: 0` (it touches the screen edge) with only the inner corners rounded. Bottom sheet: `max-height: 85dvh`, centred with `max-width: 32rem` from `sm` up. The swipe handle shows on the bottom sheet only. The list scrolls to the end only after an Add. On open it starts at the top.
- **Close-race guard:** `handleOpenChange(false)` marks the sheet as closing before it flushes. Blur handlers check `isClosing()` (a ref inside `useClosingFlag`) and do nothing. Without this, a blur that fires during the close event, before React re-renders, could commit against the old `doc` and overwrite the flush. Drafts are cleared on close and again on open.
- **Cosmetic:** while the sheet slides out, the number field already shows the saved value, but a red error that was showing stays until the popup unmounts (about 0.4 s).
- E2E steps 1–6 run as one sequential test (they share state). Step 7 is a separate test. `e2e/helpers/canvas.ts` got `nodeTexts(page, id)` to read a table's Konva Text nodes.

**What Base UI does with the keyboard (as wired):** `DrawerVirtualKeyboardProvider` sits inside `Drawer` and wraps `DrawerContent` (which renders Portal → Viewport → Popup), the same placement as the docs demo. The add row uses the docs' sticky-footer rule: a slot with `min-height: var(--footer-h)` that grows by `var(--drawer-keyboard-inset, 0px)` on `:focus-within`, and the row switches to `position: fixed` with the inset added to its bottom padding. Not checked on a real phone yet (Manual steps). The side panel is the open question.

**Verified here:** the DoD (below). Also a visual check in the in-app browser at 390×844 (bottom sheet, 3 guests typed with Enter only, invalid-number error with icon), 915×412 (right side panel, Done focused for a table with guests) and desktop (centred bottom sheet).

**Not verified (human):** everything in "Manual steps" on a real phone (keyboard inset in portrait and in the side panel, whether Enter keeps the keyboard up, swipe vs. list scroll). **Deferred by the owner (2026-12-15) until the app is deployed:** the iPhone couldn't reach the LAN dev server over home WiFi (the router appears to isolate WiFi clients; the PC side was checked: server listening, Private network, firewall allows port 3000).

## Manual QA
Reviewed 2026-12-15 at `ec9a343` (diff `9dbd4ce...HEAD`). Reviewer checks: `pnpm typecheck` ✔, `pnpm lint` ✔, `pnpm test` ✔ (21 files, 316 tests), plus a throwaway `scripts/verify.ts` (jsdom, real reducer, deleted afterwards). Playwright and `pnpm build` were not run (not allowed for the reviewer).

### Verdicts
| # | Criterion | Verdict | Evidence / reason |
|---|---|---|---|
| 1 | 10 guests with Enter only, focus stays | **PASS** | `TableSheet.test.tsx` "Enter adds the typed guest…" passes. verify.ts: 10 names submitted in a row → all 10 in order, the field is empty and focused after every one, 10 `onChange` calls. The real phone keyboard is criterion 2. |
| 2 | Keyboard never hides the add field / edited field | **MANUAL** | Needs a real phone (steps 1–3). |
| 3 | Everything through `commit`/`commitMany`, no rule re-implementation | **PASS** | grep: no `onChange` call in `TableSheet`/`TableFields`/`GuestRow`/`AddGuestRow` (only a comment). Number and limit rules come from `isValidTableNumber`/`isNumberTaken`/`canAddGuest`. `useCommit.test.ts` (4 tests) and the TableSheet/GuestRow harnesses use the real `editorReducer`. |
| 4 | Unchanged fields never dispatch | **PASS** | verify.ts: focus+blur on every input, then retyping each value with padding + Enter → 0 `onChange`, 0 toasts. Done with nothing changed → 0 `onChange`. `fieldAction` → null for "3", " 3 ", "03", " Family ", blank name on an unnamed table, " Ana ", " veg ", "  " note on a guest without a note, and a blank add. `flushActions` with unchanged drafts → `[]`. |
| 5 | Any close saves valid drafts in one `onChange`, drops invalid | **MANUAL** | verify.ts: Escape and Done (each with an edited guest name still focused, "Petar" in the add field and a taken number) → exactly 1 `onChange`, both saved, number dropped. Blank guest name at close → dropped, saved name kept. **Swipe and backdrop tap need a browser** (steps 6–7). See uncertainty U1. |
| 6 | D1–D12 at 390×844, 915×412, desktop | **MANUAL** | Layout, side panel and swipe only show in a browser (steps 4–12). |
| 7 | Icon + text, ≥ 44 px, `t()`, error text + icon | **PASS** | verify.ts on the rendered sheet: Done, Remove and Add each have an svg, text and `h-11`. All 5 inputs have `h-11 text-base md:text-base`. Every visible text node and placeholder matches an `en.ts` string. `TableSheet.test.tsx` asserts the number error has an svg + `aria-invalid` + `aria-describedby`. |
| 8 | Focus trapped, starts per D4, inputs labelled | **MANUAL** | D4: `TableSheet.test.tsx` "focuses the add field…" / "focuses Done…" pass. Labels: verify.ts found an accessible name on all 5 inputs. **The focus trap** (Tab wrapping) needs a browser (step 13). |

### Confirmed defect (outside the acceptance criteria, low severity)
- **D-1: Removing the last guest of a full (50) table doesn't move focus to the add field.** Spec: "Focus then moves to the next row's name, or to the add field if it was the last row." `handleRemoved` focuses `addRef` in the same event, before the re-render, while the add input is still `disabled` (the table was full), so `focus()` does nothing. Evidence: verify.ts with 50 guests, click the last Remove → `document.activeElement` is the **Done** button, not the add field. Repro: step 15. No acceptance criterion covers it, so it doesn't fail the review. The owner decides whether to fix it now or later.

### Uncertainties (not resolved; need a human or the owner)
- **U1: One `onChange` when a pointer closes the sheet while a row field is focused.** Base UI closes on backdrop **click** (`outsidePressEvent: 'intentional'` when there is a backdrop, `dialog/root/useDialogRoot.js`). In browsers where mousedown moves focus (Chrome/Edge on desktop: onto the Done button, or to the body for the backdrop), the focused guest/name field saves on blur first (1 `onChange`, D5), then the close flush saves the rest, e.g. the add-row text (a 2nd `onChange`). Every valid value is still saved. Only the "exactly one `onChange`/one history step" count is at stake, and only in this mix. Not checked in a browser. **Owner:** decide if a blur save just before a close is OK (it already counts as saved by D5), or if 101 needs it merged.
- **U2: E2E 7 vs D12.** At 915×412 the panel (420 px wide × 412 px tall) can't be "taller than it is wide". The implementer changed the E2E assertion and kept D12 (see Notes). The owner should confirm the panel width.
- **U3: 85 % of the *visible* viewport.** The bottom sheet uses `max-height: 85dvh`. `dvh` doesn't shrink for the iOS keyboard. Base UI's keyboard inset should cover it, but only a phone can tell (step 2).

### Steps
Run `pnpm dev` and open `/dev/editor`. Steps 1–3 need a real phone. By the owner's decision these can wait until after deploy (009). The phone must be on the hotspot for a LAN test.

1. **Phone, portrait:** add a round table and tap it twice. Type 10 names, pressing the keyboard's Enter after each. → The keyboard stays open between names. The add field and Add stay visible right above the keyboard. Each new name appears just above the add row. Write down whether Enter ever closes the keyboard (`enterKeyHint="enter"`).
2. **Phone, portrait:** tap guest 1's name, then its note, and type. → The field you are typing in is never under the keyboard. The sheet is never taller than the visible area above the keyboard.
3. **Phone, landscape (side panel):** repeat steps 1–2. → The same results in the right-hand panel. The add row stays above the keyboard.
4. **390×844 (browser device mode or phone):** add a table. Tap it once → it is selected and no sheet appears. Tap it again → a bottom sheet opens from the bottom edge, titled "Table 1". It shows "No guests yet" and "No guests yet. Type a name below.", and the add field has focus (D1, D4).
5. Type "Ana", Enter, "Marko", Enter. Click Done. Open the sheet again. → Focus is on **Done** and no keyboard opens (D4). The count reads "2 guests".
6. Type "Petar" in the add field (no Enter) and **swipe the sheet down** by its header. → It closes, and the canvas table shows "👤 3" (D11, swipe).
7. Open the sheet, type "Jovan" in the add field (no Enter) and **tap the dark backdrop**. → It closes, and the table shows "👤 4". Then open it, type "Mila" and press **Escape** (desktop) → "👤 5".
8. Open the sheet and click into Ana's name. → A note field appears under it. Tab to the note → it stays. Tab to Remove → it stays. Tab out of the row → it disappears. Type "vegetarian" in the note, Enter → the note stays visible after you leave the row (D9).
9. Clear Marko's name and tap elsewhere. → "Marko" comes back, and a toast says "A guest needs a name. Tap Remove to delete them."
10. Tap Remove on a guest. → They disappear at once with no confirm (D6), and focus moves to the next row's name.
11. Add a second table and open it. Set Number to 1 and tap Name. → A red message with a warning icon says "Number 1 is already used", and "1" stays in the field. Try "0" and "2.5" → "Use a whole number from 1 to 9999". Close and reopen → the field shows the saved number with no error (D8). Then type a free number + Enter → the title and the canvas update.
12. After closing the sheet in step 11, the table is still selected and the selection bar shows Rotate/Delete/Done. The sheet itself has no Rotate or Delete (D10).
13. **Desktop:** open the sheet. Press Tab repeatedly, then Shift+Tab. → Focus cycles only through the sheet's controls and never reaches the canvas or toolbar behind it. The sheet is a centred bottom sheet, at most 32 rem wide. Buttons look at least 44 px tall.
14. **915×412 (landscape):** open the sheet. → It slides in from the right edge at full height, about 420 px wide, with no swipe handle. Swipe or drag it to the right → it closes and saves pending text, as in step 6. Scrolling a long guest list up and down scrolls the list and doesn't close the panel.
15. **Known defect D-1:** on a table with 50 guests (the add row says "Max 50 guests per table" and is disabled), tap Remove on the **last** guest. → Expected by spec: focus goes to the add field, which is now enabled. Actual (reviewer check): focus goes to Done. Record whether you accept it or want it fixed.
