# 004: Canvas editor component (local state only)

**Goal:** A touch-friendly react-konva editor component that renders and edits a `PatternDoc` using only 001's rules. The viewer (007) reuses it in read-only mode, and 005/006 build on it.
**Depends on:** 000 (DONE), 001 (DONE; code against the merged API in `lib/pattern/*`). **Never re-implement the rules in the UI.**
**Parallel with:** 002, 003 (both DONE) · **PRD refs:** FR-06, FR-07, FR-08, FR-09, FR-10, FR-11, FR-12, NFR-01, NFR-02, NFR-05, NFR-07

## Decisions (from the planning Q&A, 2026-12-14)
| # | Decision |
|---|---|
| D1 | **Table tap (edit mode):** the first tap on a table selects it. A **second tap on the already-selected table** calls `onTableTap(tableId)` (005 opens the guest sheet from it). The selection bar has **no** "Guests" button. *Owner-accepted exception* to the "every gesture has a visible button" rule (see Notes). In readOnly, one tap calls `onTableTap` straight away. |
| D2 | **Only the selected object can be dragged.** A drag that starts on an unselected object pans the view, like a drag on empty space. Tap first, then drag. |
| D3 | **Live drag feedback:** while an object is dragged or resized, 001's `canPlace` is checked on each move. The object gets a **red outline** where it can't be dropped. On drop the rejection still snaps back (200 ms tween) and shows the toast "No room there". |
| D4 | **One bar that changes its contents:** with nothing selected it shows the add buttons (Round table · Rect table · Wall · Area). With something selected, the **same bar** shows that object's actions plus **Done** (deselect). There is never a second stacked bar. Hidden in readOnly. |
| D5 | **Bar placement:** at the **bottom** in portrait and on desktop. On a **short landscape screen** (`(orientation: landscape) and (max-height: 500px)`, e.g. 915×412) it becomes a **vertical rail on the left edge**. It's the same component, and only the layout changes in CSS. |
| D6 | **Area editing:** the area's bar has **Edit**, which opens a small shadcn `Dialog` ("Edit area") with a Label `Input` (max 40) + a **NO SPACE** `Checkbox` + Cancel/Save. Save sends **one** `updateArea` action. A rejected save (e.g. NO SPACE ticked while an object sits on the area, or a blank label) keeps the dialog open and shows the toast "No room there", or an inline "Please type a label." for a blank label. |
| D7 | **Resize handles:** round table = 4 corners, ratio kept. Rect table and area = **all 8 anchors**. Wall = only the 2 anchors on its long axis. Handles are ≥ 20 px on screen and have an enlarged invisible hit area (≥ 36 px). |
| D8 | **Room resize:** tapping the room's **floor** (inside the room, not on an object) selects the room. Only then does a square handle (≥ 32 px on screen at any zoom) appear on its bottom-right corner, and the bar shows the hint "Drag the corner to resize the room" + Done. Tapping the grey area outside the room deselects. *Owner-accepted* refinement of FR-06's "visible handle" (see Notes). |
| D9 | **Auto-fit** runs on the first render and on an **orientation change** only. Other size changes (keyboard, mobile URL bar) keep the current zoom and pan. The **Fit** button works at any time. |
| D10 | **After add:** the new object is selected. If it isn't fully visible, the view **pans** (zoom unchanged) to centre it. |
| D11 | **Delete confirmation is object-specific** (shadcn `AlertDialog`, Cancel has default focus, Delete uses the destructive style): "Delete table 3?" (+ "Its 4 guests will be removed too." when it has guests; "Delete table 3 · Family?" when it has a name), "Delete this wall?", "Delete area “Band”?". |
| D12 | **E2E driving (no test code in components):** the dev page puts the doc JSON in a `<pre data-testid="doc-json">`, the last `onTableTap` id in `<p data-testid="tapped-table">`, and assigns the Konva namespace to `window.__konva` (dev page only). Specs find nodes with `Konva.stages[0].findOne('#<objectId>')` and its `getClientRect()`, then drive **real pointer/touch input** at those screen coordinates. |

## Read first
- `docs/PRD.md` §4 (FR-06…FR-12), §5, §6
- `docs/tasks/001-domain-logic.DONE.md` (Notes: the final public API) and the code in `lib/pattern/ops.ts`, `geometry.ts`, `schema.ts`
- `node_modules/next/dist/docs/app/getting-started/server-and-client-components.md`
- `node_modules/next/dist/docs/app/guides/lazy-loading.md` (`next/dynamic` with `ssr:false` is allowed **only inside a Client Component**; it renders its own `<Suspense>`)
- `node_modules/next/dist/docs/app/api-reference/functions/not-found.md`
- Konva docs: Transformer (`enabledAnchors`, `keepRatio`, `boundBoxFunc`, `anchorSize`), drag and drop with `dragBoundFunc`, the "Multi-touch scale" (pinch) demo (`Konva.hitOnDragEnabled`), "Zoom relative to pointer", fill patterns, performance tips (`listening={false}`, `perfectDrawEnabled={false}`)

## Included behaviour

### Public component
`Editor({ doc, onChange, readOnly = false, onTableTap? }: EditorProps)` (`'use client'`, named export).
- It's controlled: every edit builds an `Action` and calls `editorReducer(doc, action)`. If `next === doc`, the edit was **rejected**: the UI shows feedback (snap back + toast) and does **not** call `onChange`. Otherwise it calls `onChange(next)`.
- `onChange` is called **only on commits** (drag end, transform end, button press, dialog save), never during a drag (006 relies on this).
- The editor fills its parent (`h-full w-full`, flex). The parent owns the page height.
- Selection and the view (scale, x, y) are local state. They are not part of the doc.

### Layout
- The canvas fills the remaining space. Stage background is light grey.
- The bar follows D4/D5: icon + text label on every button, each ≥ 44 px, `env(safe-area-inset-*)` respected. In portrait the bottom bar scrolls horizontally if the buttons don't fit at 360 px.
- Zoom controls float at the bottom-right of the canvas (inside the canvas area, so never under the bar): **+**, **−**, **Fit**, each icon + label, ≥ 44 px. They are shown in readOnly as well.
- **RotateHint:** in portrait and not readOnly, a small dismissible banner at the top of the canvas says "Tip: turn your phone sideways for more space" with a close button (icon + "Close" label). The dismissal is saved in `localStorage` (`tpm.rotateHintDismissed`). Reading `localStorage` must not cause a hydration mismatch, so read it after mount.

### Rendering
- **Room:** a white rect with a 2 px dark border. When selected: a highlight border + the corner handle (D8).
- **Round table:** a circle. **Rect table:** a rounded rect. Both have a light fill and a dark stroke. Centre text: the number (large), and below it the name (small, ellipsis, only when set) and "👤 n" (guest count).
- **Wall:** a solid near-black rect.
- **Area:** a light grey rect with a dashed border and the label centred. With `noSpace`, it uses a 45° hatch pattern fill (`hatch.ts`, built **once** on an offscreen canvas and cached) + the label + a small "NO SPACE" tag (colour is never the only signal, NFR-07).
- **Selected object:** a Konva `Transformer` (D7) plus a selection stroke. **Illegal position while dragging/resizing:** red outline (D3).
- Every object node gets `id={obj.id}` and `name={obj.kind}` (used by the E2E specs, D12). Text nodes use `listening={false}`.

### Interaction (edit mode)
- **Add:** a bar button calls `createObject(kind, viewCentreInWorld, doc)`. `null` → toast "No free space" and nothing is added. Otherwise dispatch `{ type: "add", obj }`, select it, and pan to it if it's off-screen (D10). Reaching the 300-object limit: the reducer rejects `add`, which shows the same "No free space" toast.
- **Tap:** tapping an object selects it. Tapping a selected table calls `onTableTap` (D1). Tapping the room floor selects the room (D8). Tapping outside the room, or **Done**, deselects. A tap that ends a drag is not a tap.
- **Drag (selected object only, D2):** `dragBoundFunc` keeps the object inside the room, using 001's `clampToRoom` in world coordinates (convert from absolute/screen coordinates through the stage transform). During the drag: the D3 live check. On `dragend` → dispatch `move`. If rejected → tween back to the doc position (200 ms) + toast "No room there".
- **Resize:** Transformer with `rotateEnabled={false}`, anchors per D7, and a `boundBoxFunc` that refuses boxes below the 001 minimums (`MIN`, `WALL_THICKNESS` stays the wall's short side). During the transform: the D3 live check. On `transformend`: read `scaleX/scaleY`, reset the scale to 1, compute `x, y, w, h`, and dispatch `resize`. If rejected → restore the node to the doc box + toast.
- **Room resize (D8):** dragging the handle shows the live size. On drag end → dispatch `resizeRoom`. If rejected (below min, above max, or cutting off an object) → the handle snaps back + toast "No room there".
- **Selection bar contents:**
  - Round table: Delete · Done
  - Rect table: Rotate 90° · Delete · Done
  - Wall: Rotate 90° · Delete · Done
  - Area: Edit · Rotate 90° · Delete · Done
  - Room: hint text · Done
- **Rotate 90°** dispatches `rotate90`. If rejected → toast "No room there" (the doc and canvas don't change).
- **Delete** opens the D11 dialog, which dispatches `delete` on confirm and clears the selection.
- If the selected object disappears from `doc` (e.g. 005 deletes it, or a later undo removes it), the selection is cleared.

### Zoom & pan (edit and readOnly)
- A drag on empty space, the room floor or an unselected object pans the stage.
- Two-finger pinch zooms around the pinch centre, clamped to 0.25–4. While two fingers are down, the object drag is cancelled/disabled. The stage transform is applied imperatively during a gesture and saved to React state when it ends (NFR-05).
- **+ / −** zoom by 1.25× around the view centre (clamped). **Fit** scales the room to fit the canvas with 24 px padding and centres it. Auto-fit per D9.
- The mouse wheel zooms around the pointer on desktop (clamped).
- All the view math is pure and unit-tested (`lib/editor/view.ts`, see Files).

### readOnly
No bar, no Transformer, no selection, no dragging of objects, no room handle, no RotateHint. Tapping a table calls `onTableTap` at once. Pan, pinch, wheel, +/−/Fit work.

### Dev playground `/dev/editor`
- `app/dev/editor/page.tsx` (Server Component): `if (process.env.NODE_ENV === 'production') notFound()`, then render `<DevEditorPlayground />`.
- `DevEditorPlayground` (client): holds `doc` in `useState(emptyDoc())` and renders `<Editor>` at the full viewport height (`h-dvh`). It has a "Read-only" switch, an **"Add 100 tables"** debug button (fills via `createObject` + `editorReducer`; 009 removes it), the hidden `doc-json` `<pre>`, the `tapped-table` line and `window.__konva` (D12).
- Dev-only text in the playground also goes through `t()` (keys under `dev.*`).

### i18n keys (`lib/i18n/en.ts`)
`editor.add.round` "Round table" · `editor.add.rect` "Rect table" · `editor.add.wall` "Wall" · `editor.add.area` "Area" · `editor.rotate` "Rotate 90°" · `editor.delete` "Delete" · `editor.edit` "Edit" · `editor.done` "Done" · `editor.zoomIn` "Zoom in" · `editor.zoomOut` "Zoom out" · `editor.fit` "Fit" · `editor.noRoom` "No room there" · `editor.noFreeSpace` "No free space" · `editor.noSpaceTag` "NO SPACE" · `editor.roomHint` "Drag the corner to resize the room" · `editor.rotateHint` "Tip: turn your phone sideways for more space" · `editor.close` "Close" · `editor.area.title` "Edit area" · `editor.area.label` "Label" · `editor.area.noSpace` "NO SPACE (nothing can go here)" · `editor.area.labelRequired` "Please type a label." · `editor.delete.table` "Delete table {number}?" · `editor.delete.tableNamed` "Delete table {number} · {name}?" · `editor.delete.guests` "Its {n} guests will be removed too." · `editor.delete.guest` "Its 1 guest will be removed too." · `editor.delete.wall` "Delete this wall?" · `editor.delete.area` "Delete area “{label}”?" · `editor.guestCount` "👤 {n}" · `dev.*` (playground labels). Reuse `common.cancel` / `common.save`. Implementers may adjust the key names, but the wording above is agreed.

## Excluded behaviour (out of scope)
- The guest sheet and table number/name editing (005), persistence/autosave (006), the viewer page (007), undo/redo (101), Serbian (102).
- A "Guests" button in the selection bar (D1). A "Room size" button or numeric room inputs (D8).
- Keyboard shortcuts (including Delete/Escape keys), multi-select, copy/paste, grid snapping, alignment guides, auto-scroll while dragging near the screen edge, free-angle rotation, everything in PRD §3.3.
- Changing `lib/pattern/*` (001 owns it). If the API seems to be missing something, STOP and ask.

## Architecture & design decisions
- **Rules only in 001:** placement, overlap, clamping, sizes, numbering and limits come from `editorReducer`, `createObject`, `canPlace`, `clampToRoom`, `MIN`, `WALL_THICKNESS`, `ROOM` and `LIMITS`. The components contain no overlap/insideness math.
- **View math is UI math, not a rule:** `lib/editor/view.ts` (pure, no React/Konva) holds `type View = { scale, x, y }`, `clampScale`, `zoomAt(view, point, factor)`, `fitView(room, viewport, padding)`, `screenToWorld` / `worldToScreen`, `centreOn(view, box, viewport)` and `isFullyVisible(view, box, viewport)`.
- **Client-only Konva:** `Editor.tsx` (`'use client'`) loads `EditorCanvas` via `dynamic(() => import('./EditorCanvas').then(m => m.EditorCanvas), { ssr: false })`. Nothing outside `EditorCanvas` and `shapes/*` imports `konva` or `react-konva` (the bars, dialogs and Editor stay testable in jsdom).
- **Editor ↔ canvas contract:** `EditorCanvas` receives `doc`, `view`, `selectedId`, `readOnly` and callbacks (`onSelect`, `onTapTable`, `onCommit(action): boolean`, `onViewChange`). `onCommit` returns whether the reducer accepted the action, so the canvas knows whether to snap back. The toast is shown by Editor in one place (`useCommit` helper).
- **Layers:** a background/room layer, an objects layer, and a UI layer (Transformer, room handle). This keeps redraws cheap with 100 objects (NFR-05).
- **Touch setup:** `Konva.hitOnDragEnabled = true` (pinch demo). The stage is draggable for panning. Only the selected node has `draggable`. Pinch cancels the drags.
- **Dialogs:** shadcn `AlertDialog` (delete) and `Dialog` (area). No hand-rolled overlays. Toasts use the existing `sonner` `<Toaster />`. If its default position covers the bar at 390 px, change it in `components/ui/sonner.tsx` and record that in Notes.
- **Icons:** `@hugeicons/react` + `@hugeicons/core-free-icons` (already in use). **No new dependencies.**

## Files
- `components/editor/Editor.tsx` (`'use client'`; the public component, selection/view state, commit + toast)
- `components/editor/EditorCanvas.tsx` (Konva stage; dynamic, `ssr:false`)
- `components/editor/shapes/RoomShape.tsx`, `TableShape.tsx`, `WallShape.tsx`, `AreaShape.tsx`
- `components/editor/ActionBar.tsx` (D4/D5 responsive shell), `Toolbar.tsx` (add buttons), `SelectionBar.tsx`
- `components/editor/ZoomControls.tsx`, `RotateHint.tsx`
- `components/editor/AreaDialog.tsx`, `DeleteObjectDialog.tsx`, `deleteMessage.ts` (pure: object → dialog text via `t()`)
- `components/editor/useStageSize.ts`, `usePinchZoom.ts`, `hatch.ts`
- `lib/editor/view.ts`
- `app/dev/editor/page.tsx`, `components/dev/DevEditorPlayground.tsx`
- Tests: `lib/editor/view.test.ts`, `components/editor/deleteMessage.test.ts`, `components/editor/Editor.test.tsx`, `components/editor/AreaDialog.test.tsx`, `e2e/editor.spec.ts`, `e2e/helpers/canvas.ts`
- `lib/i18n/en.ts` (editor and dev keys)
- Maybe: `components/ui/sonner.tsx` (toast position only, see above)

## Prerequisites
- 000 and 001 are `.DONE.md` and merged into `master` (true as of 2026-12-14). 002/003 are done too, but 004 doesn't use them.
- `konva` 10.x and `react-konva` 19.x are installed. The shadcn `alert-dialog`, `dialog`, `input`, `checkbox`, `label`, `button` and `sonner` components exist.
- `/dev/*` is not protected by `proxy.ts` (`lib/auth/routes.ts`), so the playground opens without sign-in. Playwright's `webServer` runs `pnpm dev`, so the page is available.
- Branch `task/004-canvas-editor` from `master`. Record `git rev-parse HEAD` in Notes first.

## Tests to write first
- **`lib/editor/view.test.ts`:** `clampScale` caps at 0.25 and 4. `zoomAt` keeps the world point under the pointer fixed. `fitView` fits a 1000×600 room in 390×600 and 915×300 viewports with 24 px padding and centres it. Fit for a 4000×4000 room clamps at 0.25 if needed. `screenToWorld(worldToScreen(p)) ≈ p`. `isFullyVisible` / `centreOn` for boxes inside and outside the view.
- **`components/editor/deleteMessage.test.ts`:** a table without guests, with 1 guest, with 4 guests, with a name; a wall; an area with its label.
- **`components/editor/Editor.test.tsx`** (jsdom; mock `./EditorCanvas`, or `next/dynamic`, with a stub that exposes its callback props as buttons):
  - Edit mode renders the 4 add buttons. readOnly renders none of the bars.
  - Clicking "Round table" on an empty doc calls `onChange` once with 1 round table numbered 1, and the bar switches to the selection actions + Done.
  - On a full room (a fixture where `createObject` returns null), "Rect table" doesn't call `onChange` and a toast "No free space" appears (spy on `sonner`'s `toast`).
  - A rejected commit (`move` onto a NO SPACE area) returns `false`, doesn't call `onChange`, and shows "No room there".
  - Selecting a table once doesn't call `onTableTap`. Tapping the same table again does. In readOnly, the first tap calls it.
  - Selection bar contents per kind (round has no Rotate; area has Edit).
  - Delete → dialog text from `deleteMessage` → Cancel keeps the doc; Delete calls `onChange` without the object and clears the selection.
- **`components/editor/AreaDialog.test.tsx`:** Save with a new label + NO SPACE dispatches one `updateArea` with both fields. A blank label shows the inline error and doesn't dispatch. A rejected save keeps the dialog open.
- **`e2e/editor.spec.ts`** on `/dev/editor`, projects `mobile` + `mobile-landscape` (+ `desktop` where noted). The helpers in `e2e/helpers/canvas.ts` read node rects via `window.__konva` (D12) and use `page.mouse` / `page.touchscreen` (touch on mobile).
  1. Add one of each type → the doc JSON has 4 objects of the 4 kinds.
  2. Select the area → Edit → tick NO SPACE → Save → the doc shows `noSpace: true`. Select a table, drag it onto the area → the doc JSON is unchanged, "No room there" is visible, and the table node is back at its doc position.
  3. Drag an **unselected** table → the doc is unchanged, but the stage position changed (it panned).
  4. Select the rect table → Rotate 90° → its w/h are swapped in the doc.
  5. Select a table → Delete → the dialog shows "Delete table 1?" → Cancel keeps it → Delete removes it.
  6. Tap a table once → `tapped-table` stays empty. Tap it again → it shows the table id.
  7. Tap the room floor → the handle appears → drag it outward → the room w/h grow in the doc. Drag it inward past an object → the doc is unchanged + toast.
  8. Zoom in twice, then Fit → the room's client rect lies fully inside the canvas.
  9. `mobile-landscape`: the bar's bounding box is on the left edge and taller than it is wide. `mobile`: the bar is at the bottom.
  10. readOnly switch on → no add buttons, and tapping a table immediately sets `tapped-table`.

## Acceptance criteria
- [ ] Every rule is enforced only through 001 functions. `grep -rnE "Math\.hypot|overlaps\(|insideRoom\(" components/ lib/editor/` finds nothing, and `canPlace`/`clampToRoom` are only imported from `@/lib/pattern/*`.
- [ ] `onChange` is called only on commits, never during a drag or transform (unit test + code inspection).
- [ ] Every rejected action shows the snap back (where there is something to snap) **and** the toast. Nothing fails silently.
- [ ] D1–D11 behave as described at 390×844 (portrait), 915×412 (landscape rail) and desktop.
- [ ] All buttons have an icon + text label and are ≥ 44 px. All text comes from `t()`.
- [ ] readOnly mode: no bar, Transformer, selection, object dragging, room handle or hint. Tap → `onTableTap`, and zoom/pan/Fit work.
- [ ] Konva is only imported in `EditorCanvas.tsx` and `shapes/*`, and only loaded client-side (`ssr:false`). The landing page bundle doesn't include it.
- [ ] `/dev/editor` returns 404 under `pnpm build && pnpm start`.
- [ ] 100 objects stay smooth ("Add 100 tables", then pan/pinch/drag on a real phone; checked by the human).
- [ ] Works with touch on a real phone: select, drag, pinch, pan, resize and the room handle don't fight each other (checked by the human).

## Implementation steps
1. Check that 000/001 are `.DONE.md`. Branch `task/004-canvas-editor` from `master`. Write `git rev-parse HEAD` in Notes.
2. Read the "Read first" docs (especially lazy-loading in the installed Next docs).
3. Add the i18n keys.
4. Write the tests first (view, deleteMessage, Editor, AreaDialog, e2e + canvas helper). Commit `test(004): ...`.
5. Build `lib/editor/view.ts` until its tests pass.
6. Build the non-Konva UI: `ActionBar` (D5 CSS), `Toolbar`, `SelectionBar`, `ZoomControls`, `RotateHint`, `AreaDialog`, `DeleteObjectDialog`, `deleteMessage`, and `Editor` (state, commit/toast, dynamic canvas). Get the Editor unit tests green.
7. Build `EditorCanvas` + shapes: rendering, `hatch.ts`, selection/tap rules (D1, D2, D8), drag + live check + snap back, Transformer (D7), room handle, pan/pinch/wheel (`usePinchZoom`, `useStageSize`, auto-fit D9, pan-to-new D10).
8. Build the dev playground (`notFound` in prod, `doc-json`, `tapped-table`, `window.__konva`, read-only switch, "Add 100 tables").
9. Run the e2e spec on all listed projects, then check 390 px portrait, 915×412 and desktop by hand in the dev server.
10. Run the full DoD. Commit `feat(004): ...`. Write Notes (deviations, Toaster change if any, anything 005/006/007 must know).

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/editor.spec.ts`

## Notes for other tasks (do not edit their files in 004)
- **005:** the sheet opens on the **second** tap of a table (or when `onTableTap` fires). `e2e/guests.spec.ts` must tap the table twice. The footer's Rotate/Delete should reuse `DeleteObjectDialog`/`deleteMessage` from 004 for the same wording.
- **006:** `onChange` only fires on commits, so autosave never runs mid-drag. Give `Editor` a parent with a fixed height (e.g. `h-dvh` minus the header).
- **007:** readOnly tap → `onTableTap` right away. The viewer doesn't need any extra props.
- **101:** each area edit is a single `updateArea` (one history step). The delete-confirm rules in 101 apply to `DeleteObjectDialog`.
- **009:** remove "Add 100 tables" (and `window.__konva`, or keep it behind the prod `notFound()` guard) in `app/dev/**`.

## Manual steps (human)
Run `pnpm dev -H 0.0.0.0` and open `http://<your-PC-LAN-IP>:3000/dev/editor` on your phone. In portrait and landscape: add one of each object, select/drag/resize each one, try dragging onto a NO SPACE area, pinch and pan, resize the room, tap a selected table twice, then press "Add 100 tables" and check that it stays smooth.

## Notes
- Plan refinement (2026-12-14): decisions D1–D12 above replace the earlier draft of this spec.
- **Owner-accepted UX exceptions** (CLAUDE.md: "every gesture has a visible button alternative"):
  1. Opening the guest sheet in edit mode is a **second tap on the selected table**, with no button (D1).
  2. The room's resize handle appears only **after tapping the room floor** (D8). FR-06 says "visible corner handle"; it is visible once the room is selected.
  The owner chose both on purpose in the planning Q&A. Reviewers should not count them as FAIL.

### Implementation notes (2026-12-14)
- **Starting Git revision:** `5a8c90b08ef884912b3a06defa41bc4c72d8941a` (branch `task/004-canvas-editor`, created earlier at `master`'s HEAD).
- **DoD (2026-12-14):** `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/editor.spec.ts` all green: 17 test files / 258 unit tests, and 30/30 E2E (all 10 specs on `mobile`, `mobile-landscape` **and** `desktop`).
- **Checked by hand:** `pnpm build && pnpm start` → `/dev/editor` returns **404** and `/` returns 200. None of the landing page's JS chunks contain Konva. `grep -rnE "Math\.hypot|overlaps\(|insideRoom\(" components/ lib/editor/` finds nothing. Screenshots at 412×915 portrait, 915×412 (left rail) and 1280×720 desktop look right, including anchor resize, the room handle and "Add 100 tables".
- **Canvas contract (small change from the spec):** `EditorCanvas` gets one `onTap(target)` callback instead of `onSelect` + `onTapTable`. `target` is an object id, `ROOM_ID` (`"room"`, the floor) or `null` (outside the room). Editor decides between select / `onTableTap` / deselect in one place (D1/D8), so the unit tests can cover it without Konva. The props type and `ROOM_ID`/`ROOM_HANDLE_ID` are in `components/editor/canvasTypes.ts`.
- **Extra files that aren't in the spec's list:** `components/editor/canvasTypes.ts`, `useCommit.ts` (the spec's "useCommit helper"), `shapes/ObjectNode.tsx` (each object's Group with drag/transform handling), `shapes/SelectionTransformer.tsx`, `shapes/RoomHandle.tsx` and `shapes/style.ts` (colours).
- **Where Konva is imported:** at runtime only in `EditorCanvas.tsx` and `shapes/*`. `usePinchZoom.ts` has `import type` from konva only, which is erased at build. As D12 requires, the dev playground does `import("konva")` lazily to set `window.__konva`. It's dev-only code behind the production `notFound()`.
- **No-op commits are skipped, not rejected:** the reducer returns the same reference for both illegal and no-op actions. So when a drag/resize/room drag ends on the doc's own (rounded) box, the node goes back to the doc position silently. Likewise, an Area dialog Save with nothing changed just closes. Without this, a drag that ends where it started would wrongly show "No room there".
- **Pinch cancels drags:** when a second finger lands, an ongoing object drag, Transformer resize or room-handle drag is stopped and snaps back **without** a commit. The lift that ends a pinch doesn't count as a tap.
- **Transformer `padding` = 12 px (refines D7):** in portrait the 1000×600 room fits at ≈0.36×, so an 80-unit table is ≈29 px on screen. With the anchors on the object's edges, their ≥ 36 px hit areas covered the whole table, so the second tap (D1) and the drag hit the anchors instead (found by E2E 2 and 6 on `mobile`). The padding moves the anchors outward. Their hit areas (20 px + 18 px hit stroke = 38 px) now reach only ~7 px inside the object, and the anchors stay 20 px on screen.
- **Toast position:** `components/ui/sonner.tsx` now has `position="top-center"`. Sonner's default puts toasts at the bottom on phones, over the editor bar (and over the dashboard's sticky "New pattern" bar). This applies app-wide.
- **i18n:** all the agreed keys were added. Extra keys: `editor.toolbar` ("Editor tools", the bar's accessible name), `editor.roomSize` ("{w} × {h}", the live room size while dragging the handle), `dev.readOnly`, `dev.add100`. `tapped-table` shows the bare id (no label), as the E2E expects.
- **"Add 100 tables"** first grows the room to at least 2000×1200 through `resizeRoom`, because 100 round tables (Ø80) don't fit in 1000×600. It then adds them via `createObject` + `editorReducer` on a grid near the top-left. Press Fit afterwards to see them all.
- **Auto-fit (D9):** this is "orientation of the canvas box changed" (width ≥ height or not), so a desktop window that is resized across square also refits. The keyboard and the URL bar don't flip it.
- **E2E driving:** drags on touch projects use CDP `Input.dispatchTouchEvent` (real touch events). Taps use `page.touchscreen.tap`, and desktop uses the mouse. Pinch is not automated, so it's covered by the `pinchView` unit tests + the human phone check.
- **For 005/006/007:** `DeleteObjectDialog` takes `{ obj, onCancel, onConfirm }` and `deleteMessage(obj)` returns `{ title, description? }`. `Editor` needs a parent with a definite height (`h-full` inside it). `onChange` fires only from `useCommit` (button/dialog/drop/transform end).
- **Not done here (human):** the real-phone checks in "Manual steps" (touch feel, 100-object smoothness, pinch).

## Review (2026-12-15)
Reviewed `5a8c90b...5103253` (branch `task/004-canvas-editor`). No implementation files were changed.

**Checks run:** `pnpm typecheck` → exit 0 · `pnpm lint` → exit 0 · `pnpm test` → 17 files / 258 tests passed (the editor files alone: 41/41, incl. `Editor.test.tsx`, `AreaDialog.test.tsx`, `deleteMessage.test.ts`, `view.test.ts`) · `grep -rnE "Math\.hypot|overlaps\(|insideRoom\(" components/ lib/editor/` → no matches · throwaway `scripts/verify.ts` (deleted) → all 30 agreed i18n strings render with the agreed wording; the "Add 100 tables" steps give 100 → 200 → 300 objects and stop at the limit; the reducer rejects a 301st `add`. Not run (too slow for review): `pnpm build`, Playwright.

| # | Acceptance criterion | Verdict | Evidence / reason |
|---|---|---|---|
| 1 | Rules only through 001 | **PASS** | The grep above finds nothing. `canPlace`/`clampToRoom` are imported only in `shapes/ObjectNode.tsx`, from `@/lib/pattern/geometry`. (`SelectionTransformer`'s `boundBoxFunc` compares against 001's `MIN` as the spec asks.) |
| 2 | `onChange` only on commits | **PASS** | Unit tests: selecting/tapping never calls `onChange`; add, rotate, delete, area save and `onCommit` call it once. A grep of call sites shows `onChange` only in `useCommit`, and the canvas calls `onCommit` only in `dragend`/`transformend` (`ObjectNode.tsx:79,94`, `RoomHandle.tsx:40`), never in `dragmove`/`transform`. |
| 3 | Rejections: snap back + toast | **MANUAL** | Toasts are unit-tested (move onto NO SPACE, rotate, full room, area save). The visible snap back needs a browser: Manual QA 3–5. |
| 4 | D1–D11 at 390×844, 915×412, desktop | **MANUAL** | D1, D4 contents, D6, D11 text and Cancel/Delete are unit-tested. Layout, gestures and focus need a browser: Manual QA 1–9. |
| 5 | Icon + label, ≥ 44 px, all text via `t()` | **MANUAL** | Icon + label is unit-tested for the bar and dialog buttons. No hard-coded JSX text found by grep; the wording matches (verify script). The ≥ 44 px sizes need a browser: Manual QA 10. |
| 6 | readOnly | **MANUAL** | Unit-tested: no bar, no selection, first tap → `onTableTap`. No Transformer / drag / handle / hint and working zoom/pan need a browser: Manual QA 11. |
| 7 | Konva only in canvas/shapes, client-only, not in the landing bundle | **MANUAL** | Grep: runtime imports only in `EditorCanvas.tsx` and `shapes/*`, type-only in `usePinchZoom.ts`, plus the dev playground's `import("konva")` that D12 requires (see Uncertainty U1). `Editor.tsx` uses `dynamic(..., { ssr: false })`. The bundle check needs `pnpm build`: Manual QA 12. |
| 8 | `/dev/editor` 404 in production | **MANUAL** | The page calls `notFound()` when `NODE_ENV === 'production'`. Needs `pnpm build && pnpm start`: Manual QA 12. |
| 9 | 100 objects smooth | **MANUAL** | The button's logic adds exactly 100 tables (verify script). Smoothness needs a real phone: Manual QA 13. |
| 10 | Real-phone touch | **MANUAL** | Human check by definition: Manual QA 14. |

### Confirmed defects
None.

### Uncertainties (not resolved, not counted as FAIL)
- **U1: AC 7 wording vs D12.** `components/dev/DevEditorPlayground.tsx:47` does `import("konva")` to set `window.__konva`. D12 requires this and it's behind the production `notFound()`, but the AC's literal wording ("only imported in `EditorCanvas.tsx` and `shapes/*`") doesn't list it. The owner should confirm this exception.
- **U2: D9 auto-fit trigger.** It refits when the canvas box flips between wider-than-tall and taller-than-wide, not on the device's orientation event. So a desktop window resized across square also refits (recorded in Notes). The owner should confirm that's acceptable.
- **U3: Transformer `padding` 12 px** puts the resize anchors 12 px outside the object's edge. D7 doesn't forbid it, but it's a visible deviation from "anchors on the object". Manual QA 6 checks that it feels right.
- **U4: Touch tap double-firing.** `EditorCanvas` listens to both `onClick` and `onTap`. If a phone browser fires both for one tap, the first tap would select **and** call `onTableTap`, breaking D1. Konva's default `preventDefault` on touch should stop this, and E2E 6 reportedly passed, but I couldn't run it. Manual QA 2 checks it on a real phone.
- **U5: Area dialog state (for 005/101).** If an area is removed from `doc` while its dialog is open, `editingArea` stays `true` and the dialog would reopen the next time an area is selected. This can't happen in 004 (the dialog is modal), but it could once 005/101 can change the doc from outside.

## Manual QA
Setup: `pnpm dev -H 0.0.0.0`, then open `/dev/editor` (on a phone: `http://<PC-LAN-IP>:3000/dev/editor`). Run steps 1–11 at **390×844 portrait**, **915×412 landscape** and **desktop (1280×720)** unless a step says otherwise. In browser devtools, use device emulation with touch for the phone sizes.

1. **Bar layout (D4/D5).** Portrait and desktop: one bar at the bottom with Round table · Rect table · Wall · Area, each with an icon above the label. 915×412: the same bar is a vertical rail on the left edge, taller than it is wide. Select any object: the **same** bar swaps to its actions + Done (never a second bar). Zoom in / Zoom out / Fit float at the bottom-right of the canvas and are never covered by the bar. **Expected:** as described, and in portrait at 360 px wide the bar scrolls sideways if it doesn't fit.
2. **Table taps (D1, U4).** Add a Round table. Tap Done. Tap the table once. **Expected:** it gets selected (blue outline + corner handles) and the hidden `tapped-table` text stays empty (devtools: `document.querySelector('[data-testid=tapped-table]').textContent`). Tap it again. **Expected:** `tapped-table` now shows the table's id. On a real phone, repeat it: one tap must never do both.
3. **Drag rules (D2, D3, FR-11).** Add an Area, select it, Edit → tick NO SPACE → Save. **Expected:** hatching + "NO SPACE" tag + label. Tap Done. Drag an **unselected** table. **Expected:** the whole view pans and the table doesn't move. Select the table, then drag it over the area. **Expected:** a red outline while it's over the area; on release it slides back (~0.2 s) to where it was and the toast "No room there" appears at the top. Drag it towards a room wall. **Expected:** it stops at the room edge.
4. **Resize (D7).** Select each kind in turn. **Expected:** round table: 4 corner handles, stays a circle; rect table and area: 8 handles; wall: only the 2 handles at its ends. Shrinking stops at the minimum size. Resize a table over another object. **Expected:** red outline, then it snaps back to its old size with "No room there".
5. **Rotate / delete (D11).** Select the rect table → Rotate 90°. **Expected:** width and height swap. Put a rect table next to a wall so rotating would overlap → Rotate 90°. **Expected:** nothing changes + "No room there". Select table 1 → Delete. **Expected:** "Delete table 1?", the Cancel button has keyboard focus, Delete is red. Cancel → the table stays. Delete → it's gone and the bar shows the add buttons. Do the same for a wall ("Delete this wall?") and an area ("Delete area “Area”?").
6. **Handle hit areas (D7, U3).** On a phone in portrait (room fitted, tables small), select a table. **Expected:** handles are easy to grab, and a second tap or a drag on the table's centre hits the table, not a handle.
7. **Area dialog (D6).** Select an area → Edit. Clear the label → Save. **Expected:** "Please type a label." and the dialog stays open. Type a label longer than 40 characters. **Expected:** it stops at 40. Put a table on top of an area, then tick NO SPACE → Save. **Expected:** "No room there" toast, the dialog stays open.
8. **Room resize (D8).** Tap the white floor (not an object). **Expected:** the room outline highlights, a square handle (≥ 32 px) appears at the bottom-right, and the bar shows "Drag the corner to resize the room" + Done. Drag the handle outward. **Expected:** a live "w × h" size; on release the room grows. Drag it inward past an object. **Expected:** it snaps back + "No room there". Tap the grey area outside the room. **Expected:** deselected.
9. **Zoom and view (D9, D10, FR-12).** Zoom in twice, then Fit. **Expected:** the whole room is visible and centred. Mouse wheel on desktop zooms around the pointer. Pan the room partly off-screen, then add a table. **Expected:** the view pans (same zoom) to centre the new table. Rotate the phone (or switch the emulated size between portrait and landscape). **Expected:** the room is re-fitted. Open the Area dialog's keyboard on a phone. **Expected:** the zoom doesn't reset.
10. **Sizes and hint (NFR-02, FR-12).** In devtools, check every bar, zoom, dialog and hint button is ≥ 44×44 px with an icon and a text label. Portrait: the "Tip: turn your phone sideways for more space" banner shows at the top of the canvas; Close hides it, and a reload keeps it hidden. Landscape: no banner. With a full room (e.g. resize the room to 300×200 and fill it), press Rect table. **Expected:** "No free space" and nothing is added.
11. **readOnly (FR-18 prep).** Turn the "Read-only" switch on. **Expected:** no bar, no rotate hint, no handles, no selection outline; dragging a table pans the view instead; tapping the floor shows no room handle; one tap on a table sets `tapped-table` at once; +/−/Fit, pan, wheel (and pinch on a phone) still work.
12. **Production build (AC 7, AC 8).** Run `pnpm build && pnpm start`. Open `http://localhost:3000/dev/editor`. **Expected:** 404. Open `/` with devtools → Network (JS). **Expected:** no chunk loaded on `/` contains Konva (search the loaded JS for `Konva`).
13. **100 objects (NFR-05, real phone).** Press "Add 100 tables", then Fit. Pan, pinch, select and drag tables. **Expected:** no visible lag. Press it two more times. **Expected:** 300 objects at most (the dev button just stops, with no toast). Then press Round table in the bar. **Expected:** "No free space" and nothing is added.
14. **Real-phone touch (AC 10).** On a real phone: select, drag, pinch (put a second finger down mid-drag: the drag cancels and snaps back, no toast), pan, resize with handles, and drag the room handle. **Expected:** the gestures don't fight each other, and lifting the fingers after a pinch never selects or taps anything.
