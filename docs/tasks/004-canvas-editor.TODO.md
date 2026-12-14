# 004: Canvas editor component (local state only)

**Goal:** A touch-friendly react-konva editor component that renders and edits a `PatternDoc` using only 001's rules. The viewer also reuses it in read-only mode.
**Depends on:** 000. It uses the 001 API: if 001 hasn't been merged yet, code against the exact signatures in `001-domain-logic.TODO.md` and rebase once it lands. **Never re-implement the rules in the UI.**
**Parallel with:** 001, 002 · **PRD refs:** FR-06, FR-07, FR-08, FR-09, FR-10, FR-11, FR-12, NFR-01, NFR-02, NFR-05, NFR-07

## Read first
- `docs/PRD.md` §4 (FR-06…FR-12), §5, §6
- `docs/tasks/001-domain-logic.TODO.md` (the API you call)
- `node_modules/next/dist/docs/app/getting-started/server-and-client-components.md`
- `node_modules/next/dist/docs/app/guides/lazy-loading.md` (`next/dynamic` with `ssr:false`)
- Konva docs: Transformer, drag-and-drop with `dragBoundFunc`, multi-touch scale (pinch) demo, fill patterns

## Files
- `components/editor/Editor.tsx` (`'use client'`; the public component)
- `components/editor/EditorCanvas.tsx` (the Konva stage, loaded via `dynamic(() => import(...), { ssr:false })`)
- `components/editor/shapes/TableShape.tsx`, `WallShape.tsx`, `AreaShape.tsx`, `RoomShape.tsx`
- `components/editor/Toolbar.tsx`, `SelectionBar.tsx`, `ZoomControls.tsx`, `RotateHint.tsx`
- `components/editor/useStageSize.ts`, `usePinchZoom.ts`, `hatch.ts` (builds an offscreen canvas pattern image)
- `app/dev/editor/page.tsx` (dev-only playground: `if (process.env.NODE_ENV === 'production') notFound()`)
- `e2e/editor.spec.ts`, `components/editor/Editor.test.tsx`
- `lib/i18n/en.ts` (editor keys)

## Spec
**Props:** `Editor({ doc, onChange, readOnly = false, onTableTap? })`. The component is controlled: every user action builds an `Action`, calls `editorReducer(doc, action)`, and if `next === doc` shows the rejection feedback, otherwise calls `onChange(next)`. `onTableTap(tableId)` is called when a table is tapped (005 opens the sheet from it; in read-only mode the viewer uses it in 007).
Guest actions are owned by 005: 001 defines `addGuest` as `{ type: "addGuest", tableId, guest: { id, name, note? } }`; 005 supplies the guest `id` and passes the complete `Guest` object to the reducer.

**Layout (mobile-first):** a full-height flex column.
- The canvas fills the remaining space.
- The bottom toolbar is fixed: 4 add buttons with an icon + label (Round table · Rect table · Wall · Area), each ≥ 44 px, scrolling horizontally on narrow screens. It is hidden in readOnly mode.
- Floating zoom controls sit at the bottom-right above the toolbar: + · − · Fit.

**Rendering:**
- Room: a white rect with a 2 px dark border, on a light grey stage background.
- Round table: a circle. Rect table: a rounded rect with a light fill and a dark stroke. The centre text shows the number (large); the name (small, ellipsis) and "👤 n" (guest count) appear below.
- Wall: a solid near-black rect.
- Area: a light grey rect with a dashed border and the label centred. When `noSpace` is set, it uses a 45° hatch pattern fill (from `hatch.ts`) plus the label and a small "NO SPACE" tag.

**Interaction (not readOnly):**
- Tapping an add button calls `createObject(kind, viewportCenterInWorld, doc)`. If it returns null, show the toast `t('editor.noFreeSpace')`. Otherwise dispatch `add` and select the new object.
- Tapping an object selects it. Tapping a table also calls `onTableTap`. Tapping empty space deselects.
- Drag: `dragBoundFunc` clamps to the room. On `dragend`, dispatch `move`. If rejected, tween back to the original position (200 ms) and toast `t('editor.noRoom')`.
- Resize: Konva `Transformer` on the selected node with `rotateEnabled={false}`, `keepRatio` for round tables, anchors limited to the long axis for walls, and all 8 anchors for rect tables and areas. A `boundBoxFunc` enforces the minimums. On `transformend`, reset the scale to 1, compute w/h, and dispatch `resize`. If rejected, restore it.
- SelectionBar (it appears above the toolbar while something is selected):
  - Rotate 90° (hidden for round tables)
  - Delete (opens an AlertDialog "Delete this?" before dispatching)
  - For areas: a label `Input` and a "NO SPACE" `Checkbox`
- Room resize: a visible square handle (≥ 32 px on screen at any zoom) on the room's bottom-right corner. Dispatch `resizeRoom` on drag end and snap back if rejected.

**Zoom & pan (also in readOnly):**
- Dragging empty space pans the stage.
- Two-finger pinch zooms around the pinch centre, clamped to 0.25–4. While two fingers are down, object drag is disabled.
- +/− zoom by 1.25× around the view centre. Fit scales the room to fit with 24 px padding, and runs on first render and on resize/orientation change.
- The mouse wheel zooms on desktop.

**RotateHint:** in portrait orientation, a small dismissible banner says "Tip: turn your phone sideways for more space". The dismissal is saved in `localStorage`. It is not shown in readOnly mode.

## Out of scope
The guest sheet (005), persistence (006), undo/redo (101), table number/name editing (005), keyboard shortcuts, multi-select, copy/paste, snapping to a grid.

## Tests to write first
- `components/editor/Editor.test.tsx` (Vitest + jsdom; mock `react-konva` with simple divs if needed): renders the toolbar in edit mode and hides it in readOnly. Clicking "Round table" calls `onChange` with a doc containing 1 round table numbered 1.
- `e2e/editor.spec.ts` on `/dev/editor` (mobile + mobile-landscape):
  - Add one of each object type, and the canvas shows 4 objects (expose `data-testid` counts via a hidden debug `<pre>` in the dev page with the doc JSON).
  - Mark the area as NO SPACE, then drag a table onto it. The doc is unchanged and the toast is visible.
  - Rotate the rect table, and w/h are swapped in the doc JSON.
  - Delete with confirm removes the object. Cancel keeps it.
  - The Fit button keeps the whole room visible.

## Acceptance criteria
- [ ] Every rule is enforced by calling 001 functions only (grep: no collision math in `components/`).
- [ ] Works with touch on a real phone: drag, pinch, pan and resize don't fight each other (the human checks this).
- [ ] 100 objects stay smooth (the dev page has a "Add 100 tables" debug button, removed in 009).
- [ ] readOnly mode: no toolbar, no transformer, no dragging; tap and zoom still work.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/editor.spec.ts`

## Manual steps (human)
Open `http://<your-PC-LAN-IP>:3000/dev/editor` on your phone (run `pnpm dev -H 0.0.0.0`) and try every gesture.
