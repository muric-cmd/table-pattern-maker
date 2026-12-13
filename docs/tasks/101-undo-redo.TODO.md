# 101: Undo / redo (Phase B)

**Goal:** The creator can undo and redo any editor change, so mistakes are painless.
**Depends on:** 009 · **Parallel with:** 102 · **PRD refs:** FR-23, NFR-02

## Read first
- `docs/PRD.md` §4 (FR-23)
- `lib/pattern/ops.ts`, `components/editor/Editor.tsx`, `components/editor/EditorPage.tsx`, `lib/hooks/useAutosave.ts`

## Files
- `lib/pattern/history.ts` (pure) + `history.test.ts`
- `components/editor/EditorPage.tsx` (owns the history)
- `components/editor/Toolbar.tsx` (Undo and Redo buttons)
- `e2e/undo.spec.ts`
- `lib/i18n/en.ts` (and `sr-Cyrl.ts` if 102 has merged)

## Spec
- `history.ts`: `type History = { past: PatternDoc[]; present: PatternDoc; future: PatternDoc[] }`, with `push(h, next)` (ignored if `next === present`; clears `future`; caps `past` at 100), `undo(h)`, `redo(h)`, `canUndo` and `canRedo`.
- Every successful reducer result is pushed. Text inputs (guest name, note, table name, area label) push once on commit (blur, Enter or Save), never once per keystroke.
- Undo and Redo buttons (icon + label, ≥ 44 px) sit on the left of the toolbar and are disabled when not available. Keyboard shortcuts: Ctrl/Cmd+Z, Ctrl+Y and Ctrl/Cmd+Shift+Z, ignored while focus is in an input.
- Autosave saves `present` after an undo or redo like after any other change.
- History is per session (not persisted) and resets on page load.
- Keep the delete confirmation for **tables with guests**. Remove it for walls, areas and empty tables (undo covers them).

## Out of scope
Persisted history, version snapshots, collaborative undo.

## Tests to write first
- `history.test.ts`: push/undo/redo sequence. The cap is 100. A push after an undo clears `future`. Pushing an identical reference is a no-op.
- `e2e/undo.spec.ts`: add a table → Undo → it is gone → Redo → it is back. Move a table, undo, and it returns to its old position. Undo after reload is disabled.

## Acceptance criteria
- [ ] Undo and redo cover add, move, resize, rotate, delete, room resize, area edits, table edits and guest edits.
- [ ] Undo/redo state survives opening and closing the table sheet.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/undo.spec.ts`

## Manual steps (human)
None.
