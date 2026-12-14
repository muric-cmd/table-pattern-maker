# 005: Table & guests sheet

**Goal:** Tapping a table in the editor opens a bottom sheet where the creator edits the table's number and name and types in guests (name + optional note) as fast as possible.
**Depends on:** 001, 004 · **Parallel with:** 003, 008 · **PRD refs:** FR-13, FR-14, NFR-02, NFR-07

## Read first
- `docs/PRD.md` §4 (FR-13, FR-14), §5
- `docs/tasks/004-canvas-editor.TODO.md` (`onTableTap`, controlled `onChange`)
- shadcn `Drawer` docs

## Files
- `components/editor/TableSheet.tsx`
- `components/editor/GuestRow.tsx`
- `components/editor/Editor.tsx` (wire `onTableTap` → open the sheet; the sheet dispatches through the same reducer path)
- `components/editor/TableSheet.test.tsx`, `e2e/guests.spec.ts`
- `lib/i18n/en.ts` (sheet keys)

## Spec
- A shadcn `Drawer` opens from the bottom, with a max height of 85 % of the viewport and a scrollable body. Its title is "Table {number}" (or "Table {number} · {name}").
- **Table section:**
  - "Number" uses `Input type="number"` (inputMode numeric). On blur or Enter it dispatches `updateTable {number}`. If rejected (duplicate or < 1), it shows the inline error "Number {n} is already used" in red text and reverts the input.
  - "Name (optional)" uses `Input`, max 40, and dispatches on blur.
- **Add guest row** (sticky at the top of the list): a name `Input` (autofocus when the sheet opens, `enterKeyHint="done"`) and an **Add** button. Enter or Add dispatches `addGuest`, clears the input and **keeps focus** so the next name can be typed immediately. A blank name does nothing. The 51st guest shows the inline message "Max 50 guests per table".
- **Guest action shape:** The sheet creates `guestId = newId()` and dispatches `editorReducer(doc, { type: "addGuest", tableId, guest: { id: guestId, name, ...(note ? { note } : {}) } })`. Callers supply the guest id; the reducer does not create ids. Trim and validation remain in 001.
- **Guest list:** guests in entry order. Each `GuestRow` shows the name, and the note in a smaller muted font if present. Tapping a row expands inline editing: a name Input, a note `Textarea` (placeholder "Note (optional), e.g. vegetarian", max 200), Save, Remove (no confirm; it is a small action) and Cancel.
- **Footer:** the guest count "{n} guests", plus Rotate 90° and Delete table (with an AlertDialog that says how many guests will be removed). These reuse the 004 actions.
- In readOnly mode this component is **not** used (the viewer has its own list in 007).

## Out of scope
Moving guests between tables, drag-and-drop, bulk paste of names, capacity, sorting guests, guest search.

## Tests to write first
- `TableSheet.test.tsx`: Add + Enter dispatches `{ type: "addGuest", tableId, guest: { id, name, note? } }` with a caller-created guest id, and the input stays focused and empty. A blank name is ignored. A duplicate number shows the error and `onChange` is not called with a changed number. Editing a note updates the doc.
- `e2e/guests.spec.ts` on `/dev/editor` (mobile): add a table, tap it, add "Ana", "Marko", "Jovan" using only the keyboard Enter. Add the note "vegetarian" to Ana. Remove Jovan. Close the sheet, and the canvas shows "👤 2". Set the second table's number to 1 and see the error.

## Acceptance criteria
- [ ] Typing 10 guests requires no extra taps between names.
- [ ] The on-screen keyboard does not hide the input (the sheet scrolls, so the input stays visible on mobile).
- [ ] All changes go through `editorReducer`.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/guests.spec.ts`

## Manual steps (human)
On a real phone, add 10 guests quickly and confirm that the keyboard behaviour feels right.
