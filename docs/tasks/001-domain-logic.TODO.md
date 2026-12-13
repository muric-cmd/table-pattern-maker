# 001: Domain logic (pure TypeScript, no UI)

**Goal:** Implement every rule of the app as pure, fully tested functions, so that the UI tasks only call them.
**Depends on:** 000 · **Parallel with:** 002, 004 · **PRD refs:** FR-06, FR-08, FR-09, FR-11, FR-13, FR-14, FR-19, NFR-06, §6, §7

## Read first
- `docs/PRD.md` §4 (FR-06…FR-14, FR-19), §6, §7, §10 (A1, A2, A7)

## Files
- `lib/pattern/schema.ts`: zod schemas, inferred types, `emptyDoc()`, constants (defaults, minimums, limits)
- `lib/pattern/geometry.ts`
- `lib/pattern/numbering.ts`
- `lib/pattern/ops.ts`: `editorReducer` + `Action` type + `createObject(kind, near)`
- `lib/pattern/id.ts`: `newId()` using `crypto.randomUUID()`
- `lib/export/guestList.ts`, `lib/export/txt.ts`, `lib/export/filename.ts`
- Tests next to each file: `*.test.ts`

## Spec
**schema.ts**
- Types exactly as in PRD §6. Zod: `GuestSchema`, `ObjectSchema` (discriminated union on `kind`), `PatternDocSchema` (`version: z.literal(1)`, max 300 objects, max 50 guests per table, name 1–80 trimmed, note ≤200, table name ≤40, label 1–40).
- Constants: `DEFAULTS = { round:{w:80,h:80}, rect:{w:120,h:60}, wall:{w:200,h:16}, area:{w:160,h:100} }`, `MIN = { table:40, wallLength:40, area:40 }`, `WALL_THICKNESS = 16`, `ROOM = { minW:300, minH:200, maxW:4000, maxH:4000, defaultW:1000, defaultH:600 }`.
- `emptyDoc()` returns `{ version:1, room:{w:1000,h:600}, objects:[] }`.

**geometry.ts**
- `overlaps(a, b): boolean`. Touching edges are **not** an overlap (strict inequalities). Round tables use the circle inscribed in their box: circle–rect uses the closest-point distance, and circle–circle uses the distance between centres. Use an epsilon of 0.001.
- `insideRoom(obj, room)` checks the whole box inside `[0,0,room.w,room.h]`.
- `clampToRoom(obj, room)` returns a copy with x/y clamped.
- `canPlace(doc, obj, ignoreId?)` returns `insideRoom` AND no overlap with any other object, except that wall vs wall is always allowed (A1). Areas with `noSpace` follow the same rule as every other non-wall object, so a NO SPACE area blocks everything.
- `findFreeSpot(doc, obj, near: {x,y}): {x,y} | null` searches in a square spiral around `near` with step 10, up to the room bounds, and returns the first spot where `canPlace` is true.

**numbering.ts**
- `nextTableNumber(doc)` returns max table number + 1, or 1 if there are no tables.
- `isNumberTaken(doc, n, ignoreId?)`.

**ops.ts**: `editorReducer(doc, action): PatternDoc`
Actions: `add {obj}` · `move {id,x,y}` · `resize {id,x,y,w,h}` · `rotate90 {id}` · `delete {id}` · `updateTable {id, number?, name?}` · `updateArea {id, label?, noSpace?}` · `addGuest {tableId, name, note?}` · `editGuest {tableId, guestId, name?, note?}` · `removeGuest {tableId, guestId}` · `resizeRoom {w,h}`.
- **Any illegal action returns the same `doc` reference** (callers detect rejection with `next === doc`). Illegal means: `canPlace` fails, below minimums, a wall resized on its thick side, a round table with w≠h (enforce `h = w`), a duplicate table number, the room outside min/max or cutting off any object, a schema limit exceeded, or an empty or whitespace-only guest name.
- `rotate90` swaps w/h around the centre (`x += (w-h)/2`, `y += (h-w)/2`). It is a no-op for round tables.
- Setting `noSpace = true` on an area that already overlaps something is allowed (areas already can't overlap). No extra check is needed.
- `createObject(kind, near, doc)` builds the default object (tables get `nextTableNumber`, area label `"Area"`, `noSpace:false`), places it with `findFreeSpot`, and returns `null` if there is no space.

**export**
- `buildGuestList(doc, { includeNotes }): string[]` returns lines exactly per PRD §7.
- `toTxt(lines): string` joins with `\n` and adds a single trailing `\n`.
- `exportFilename(title, ext)` slugifies the title (lowercase, keeps Unicode letters including Cyrillic, spaces become `-`, strips `/\:*?"<>|`, falls back to `venue`) and returns `<slug>-guest-list.<ext>`.

## Out of scope
React, Konva, Supabase, .docx (that is 008), undo history (that is 101).

## Tests to write first (Vitest)
- overlaps: touching rects → false. Overlapping by 1 → true. Two circles touching → false. A circle in a rect's corner gap (bounding boxes overlap, shapes don't) → false.
- canPlace: wall vs wall overlap → true. Table on a NO SPACE area → false. Table on a normal area → false. Object partly outside the room → false.
- findFreeSpot: an empty room returns `near`. A full room returns null.
- reducer: move into a collision returns the same reference. rotate90 of a rect 120×60 at (100,100) gives 60×120 at (130,70). A rotate that would leave the room is rejected. A wall resize on the thick side is rejected. resizeRoom smaller than an object is rejected. A duplicate table number is rejected. addGuest with a blank name is rejected. The 51st guest is rejected.
- numbering: tables 1, 2, 5 → next is 6. No tables → 1.
- export: the PRD §7 fixture matches **byte-for-byte**. includeNotes=false drops the notes. A table without a name has no parentheses. An empty table prints `Guests: 0`. No tables gives `"Total guests: 0\n"`. Sorting is by number, not by creation order.
- filename: `"Ana's 18th!"` → `anas-18th-guest-list.txt`. `"Рођендан"` keeps the Cyrillic. An empty title → `venue-guest-list.txt`.

## Acceptance criteria
- [ ] All the tests above pass, with ≥ 95% line coverage on `lib/pattern` and `lib/export` (`vitest run --coverage` optional).
- [ ] No imports from React, Konva or Supabase in these files.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build`

## Manual steps (human)
None.
