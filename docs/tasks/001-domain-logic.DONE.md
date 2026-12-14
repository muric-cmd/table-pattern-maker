# 001: Domain logic (pure TypeScript, no UI)

**Goal:** Implement every rule of the app as pure, fully tested functions, so that the UI tasks only call them.
**Depends on:** 000 (must be `.DONE.md` **and merged to `main`** before starting) · **Parallel with:** 002, 004 · **PRD refs:** FR-06, FR-08, FR-09, FR-11, FR-13, FR-14, FR-19, NFR-06, §6, §7

## Read first
- `docs/PRD.md` §4 (FR-06…FR-14, FR-19), §6, §7, §10 (A1, A2, A7)
- `lib/i18n/index.ts` (`t()`, `interpolate()`)

## Decisions (agreed in Plan, 2026-12-13)
| # | Decision |
|---|---|
| D1 | Start only after 000 is `.DONE.md` and merged. Branch `task/001-domain-logic` from `main`. |
| D2 | The reducer signals rejection only by returning the **same reference**. Pure helpers explain *why* (005 uses them for its messages): `isNumberTaken`, `isValidTableNumber`, `canAddGuest`. No reason codes in the reducer. |
| D3 | **Callers pass ids.** `addGuest {tableId, guest:{id,name,note?}}`. `add {obj}` already carries an id. `createObject` calls `newId()`. The reducer never calls `newId`/`crypto`, so it is deterministic. |
| D4 | `near` is the **centre** of the new object: start at `x = near.x - w/2, y = near.y - h/2`, clamp into the room, then spiral. |
| D5 | `resizeRoom` anchors at the **top-left**. Objects keep x/y. |
| D6 | Overlap is allowed **only wall–wall** (A1). Area–area, wall–area and table–anything may touch but never overlap. |
| D7 | **Trim all strings.** A blank guest name or blank area label is rejected. A blank table name or note **removes the key**. |
| D8 | Table number: **integer 1–9999**, unique (reducer and zod). |
| D9 | Add dev dependency `@vitest/coverage-v8` (owner-approved) and a `test:coverage` script, with a 95% line threshold on `lib/pattern/**` + `lib/export/**`. |
| D10 | Export labels come from `t()` (new `export.*` keys). `buildGuestList` accepts optional `labels` so that 102 can pass Serbian ones. English output stays byte-identical to PRD §7. |
| D11 | Round-table `resize` **coerces `h = w`**, then validates. |
| D12 | x/y/w/h are **rounded to integers** (`Math.round`) in `add`, `move`, `resize`, `rotate90` and `resizeRoom` before the checks. Zod accepts any finite number. |
| D13 | Zod object schemas are `.strict()` (unknown keys are rejected), because 006 validates saved docs with `PatternDocSchema`. |

## Files
- `lib/pattern/schema.ts`: zod schemas, inferred types, `emptyDoc()`, constants
- `lib/pattern/id.ts`: `newId()` using `crypto.randomUUID()`
- `lib/pattern/geometry.ts`
- `lib/pattern/numbering.ts`
- `lib/pattern/guards.ts`: `canAddGuest`
- `lib/pattern/ops.ts`: `editorReducer`, the `Action` type, `createObject(kind, near, doc)`
- `lib/export/guestList.ts`, `lib/export/txt.ts`, `lib/export/filename.ts`
- `lib/i18n/en.ts` (add keys only: `export.table`, `export.guests`, `export.total`, `area.defaultLabel`)
- `package.json`, `pnpm-lock.yaml` (`@vitest/coverage-v8`, `test:coverage` script), `vitest.config.ts` (coverage block)
- Tests next to each file: `*.test.ts`

## Spec
**schema.ts**
- Types exactly as in PRD §6, inferred from zod.
- `GuestSchema`: `id`, `name` trimmed 1–80, optional `note` trimmed ≤200.
- `ObjectSchema` is a discriminated union on `kind`:
  - round tables refine `w === h`
  - table `number` is an int 1–9999, and the optional `name` is ≤40
  - area `label` is trimmed 1–40, and `noSpace` is a boolean
- `PatternDocSchema`: `version: z.literal(1)`, a room within min/max, ≤300 objects, ≤50 guests per table, unique table numbers and unique object ids (superRefine). All objects are `.strict()`.
- Constants:
  - `DEFAULTS = { round:{w:80,h:80}, rect:{w:120,h:60}, wall:{w:200,h:16}, area:{w:160,h:100} }`
  - `MIN = { table:40, wallLength:40, area:40 }`, `WALL_THICKNESS = 16`
  - `ROOM = { minW:300, minH:200, maxW:4000, maxH:4000, defaultW:1000, defaultH:600 }`
  - `LIMITS = { objects:300, guestsPerTable:50, guestName:80, note:200, tableName:40, label:40, maxTableNumber:9999 }`
- `emptyDoc()` returns `{ version:1, room:{w:1000,h:600}, objects:[] }`.

**geometry.ts**
- `overlaps(a, b): boolean`. Touching edges are **not** an overlap (strict inequalities, EPS = 0.001). Round tables use the circle inscribed in their box: circle–rect uses the closest-point distance, and circle–circle uses the distance between centres.
- `insideRoom(obj, room)` checks the whole box inside `[0,0,room.w,room.h]`. `clampToRoom(obj, room)` returns a copy with x/y clamped.
- `canPlace(doc, obj, ignoreId?)` returns `insideRoom` AND no overlap with any other object. Only wall vs wall is exempt (D6). A NO SPACE area blocks like any other area.
- `findFreeSpot(doc, obj, near: {x,y}): {x,y} | null` centres `obj` on `near` (D4) and clamps it into the room. It then walks a square spiral with step 10 until the rings pass the room bounds, and returns the first spot where `canPlace` is true, or `null`.

**numbering.ts**
- `nextTableNumber(doc)` returns max table number + 1, or 1 if there are no tables.
- `isNumberTaken(doc, n, ignoreId?)`, and `isValidTableNumber(n)` (an int from 1 to 9999).

**guards.ts**
- `canAddGuest(doc, tableId)` is true when the table exists and has fewer than 50 guests.

**ops.ts**: `editorReducer(doc, action): PatternDoc`
- Actions:
  - `add {obj}` · `move {id,x,y}` · `resize {id,x,y,w,h}` · `rotate90 {id}` · `delete {id}`
  - `updateTable {id, number?, name?}` · `updateArea {id, label?, noSpace?}`
  - `addGuest {tableId, guest:{id,name,note?}}` · `editGuest {tableId, guestId, name?, note?}` · `removeGuest {tableId, guestId}`
  - `resizeRoom {w,h}`
- **Any illegal action returns the same `doc` reference** (callers detect rejection with `next === doc`). Illegal means any of these:
  - an unknown id, or a duplicate id on `add`
  - `canPlace` fails, or a size is below its minimum
  - a wall is resized on its thick side (short side ≠ 16)
  - the room is outside its min/max, or would cut off an object
  - the table number is a duplicate or invalid (D8)
  - more than 300 objects or more than 50 guests
  - a blank guest name or label, or a text length over its limit
- A legal action that changes nothing may also return the same reference. The UI treats that as "nothing happened".
- Rounding (D12) and trimming (D7) happen before validation. Round-table resize coerces `h = w` (D11).
- `rotate90` swaps w/h around the centre (`x += (w-h)/2`, `y += (h-w)/2`, then round). For round tables it returns the same ref.
- Updates are immutable, so the input doc is never mutated. Setting `noSpace = true` needs no extra check (areas already can't overlap).
- `createObject(kind, near, doc)` builds the default object:
  - it gets `newId()`
  - tables get `nextTableNumber`
  - an area gets label `t('area.defaultLabel')` ("Area") and `noSpace:false`
  - it is placed with `findFreeSpot`, and the function returns `null` if there is no space.

**export**
- `buildGuestList(doc, { includeNotes, labels? }): string[]` returns lines exactly per PRD §7. `defaultExportLabels()` builds the English labels from `t('export.table' | 'export.guests' | 'export.total')`.
- `toTxt(lines): string` joins with `\n` and adds a single trailing `\n`.
- `exportFilename(title, ext)` slugifies the title and returns `<slug>-guest-list.<ext>`. The slug:
  - NFC-normalises and lowercases the title
  - drops punctuation, keeping Unicode letters (including Cyrillic) and digits
  - turns whitespace and `-` runs into a single `-` and trims `-` from both ends
  - falls back to `venue`

## Out of scope
React, Konva, Supabase, .docx (008), download/BOM (008), undo history (101), Serbian labels (102), toasts/inline messages (004/005), server actions (006). Nothing from PRD §3.3.

## Tests to write first (Vitest)
- **schema:**
  - `emptyDoc()` parses.
  - These are rejected: 301 objects, 51 guests, a round table with w≠h, a duplicate number, number 0/1.5/10000, an unknown key, a whitespace-only guest name.
- **overlaps:**
  - touching rects → false
  - overlapping by 1 → true
  - two circles touching → false
  - a circle in a rect's corner gap (bounding boxes overlap, shapes don't) → false
  - a real circle–rect overlap → true
- **canPlace:**
  - wall vs wall overlap → true
  - wall vs area overlap → false
  - table on a NO SPACE area → false
  - table on a normal area → false
  - partly outside the room → false
  - `ignoreId` excludes self
- **findFreeSpot:**
  - an empty room → the object is centred at `near`
  - `near` at the edge → the object is clamped inside
  - `near` blocked → the nearest free spot is returned
  - a full room → null
- **numbering:** tables 1, 2, 5 → 6. No tables → 1. `isValidTableNumber` boundaries (0, 1, 9999, 10000, 1.5).
- **guards:** `canAddGuest` is false at 50 guests and for an unknown table.
- **reducer** (each of these returns the same reference):
  - a move into a collision
  - a rotate that would leave the room
  - a rotate of a round table
  - a wall resized on its thick side
  - a resize below the minimum
  - resizeRoom smaller than an object
  - resizeRoom out of range
  - a duplicate table number
  - table number 0
  - addGuest with a blank name
  - the 51st guest
  - the 301st object
  - an unknown id
- **reducer** (legal actions):
  - rotate90 of a rect 120×60 at (100,100) → 60×120 at (130,70)
  - a round resize with w≠h → coerced to a square
  - a fractional move → rounded
  - names and notes are trimmed
  - a blank note or table name → the key is removed
  - the input doc is never mutated (deep-frozen fixture)
- **createObject:**
  - the first round table is numbered 1 and centred at near
  - an area has label "Area" and `noSpace:false`
  - a full room → null
- **export:**
  - the PRD §7 fixture matches **byte-for-byte**
  - includeNotes=false drops the notes
  - a table without a name has no parentheses
  - an empty table prints `Guests: 0`
  - no tables gives `"Total guests: 0\n"`
  - sorting is by number, not by creation order
  - custom `labels` are applied
- **filename:**
  - `"Ana's 18th!"` → `anas-18th-guest-list.txt`
  - `"Рођендан"` → `рођендан-guest-list.txt`
  - `""` and `"???"` → `venue-guest-list.txt`
  - `"  A  /  B "` with ext `docx` → `a-b-guest-list.docx`

## Acceptance criteria
- [ ] All the tests above pass under `pnpm test`.
- [ ] `pnpm test:coverage` reports ≥ 95% line coverage on `lib/pattern` and `lib/export`.
- [ ] No imports from react, konva, react-konva, `@supabase/*` or docx in `lib/pattern` or `lib/export` (grep).
- [ ] `editorReducer` never mutates its input and returns the same reference for every illegal action listed.
- [ ] The English export is byte-identical to the PRD §7 fixture, with labels from `t()`.
- [ ] Public API signatures match this spec exactly (004/005/008 code against them).

## Implementation steps
1. Confirm that 000 is `.DONE.md` and merged. Branch `task/001-domain-logic` from `main`. Record `git rev-parse HEAD` in Notes.
2. `pnpm add -D @vitest/coverage-v8`. Add the `test:coverage` script and the coverage config (v8, include `lib/pattern/**` and `lib/export/**`, lines 95).
3. Add the 4 i18n keys.
4. Write all tests first and commit `test(001): ...`.
5. Implement schema → id → geometry → numbering/guards → ops → export.
6. Run the DoD plus `pnpm test:coverage`. Commit `feat(001): ...`. Write Notes.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm test:coverage && pnpm build` (no Playwright spec for this task)

## Manual steps (human)
None.

## Notes
- Plan refinement (2026-12-13): decisions D1–D13 above. These change the API compared with the first spec: `addGuest` now takes a `guest` object with a caller-supplied id, there is a new `guards.ts`, and `buildGuestList` has an optional `labels` parameter. The specs for 004 and 005 still describe `addGuest {tableId,name,note?}`, so the owner should update them (this task doesn't own those files).

### Implementation notes (2026-12-13)
- **Starting Git revision:** `ba0a6ca921b975fc01a06e72c1193d96b387c074`.
- **Base branch:** this repo's default branch is `master`, not `main`. 000 is merged into `master`, and `task/001-domain-logic` started at `master`'s HEAD (D1 is satisfied in spirit).
- **Public API details the spec left open** (004/005/008 should code against these):
  - `Action` uses `type` as its discriminator, e.g. `{ type: 'move', id, x, y }`.
  - `schema.ts` exports these types: `Guest`, `RoundTable`, `RectTable`, `Table`, `Wall`, `Area`, `PatternObject`, `ObjectKind`, `Room`, `PatternDoc`. It also exports the per-kind schemas, `RoomSchema` and an `isTable(obj)` type guard.
  - `geometry.ts` exports the `Shape` (`{kind,x,y,w,h}`) and `Point` types. `overlaps`/`canPlace`/`findFreeSpot` accept any `Shape`.
  - `guestList.ts` exports the `ExportLabels` and `GuestListOptions` types. `filename.ts` exports `ExportExtension = 'txt' | 'docx'`.
- **Extra illegal case:** `addGuest` with a guest id that already exists on that table returns the same ref, because `removeGuest`/`editGuest` would otherwise hit both guests.
- **Empty table layout** (PRD §7 shows no example): `Table no. 3:` / `` / `Guests: 0` / ``, the same structure as a non-empty table with no guest lines. **Owner: please confirm.**
- **Blank text in stored data:** the export treats a blank table name or note as absent (no `()`), even if one somehow got saved.
- **Slug:** it keeps Unicode combining marks (`\p{M}`) as well as letters and digits, so letters that stay decomposed after NFC keep their accents.
- **`newId()`:** it falls back to `crypto.getRandomValues` (still a v4 UUID) when `crypto.randomUUID` is missing. `randomUUID` exists only in secure contexts, and `pnpm dev -H 0.0.0.0` over plain-http LAN is not one.
- **Reducer:** every changed object is re-normalised (round, then drop blank optional text, then the zod trim/validate step, then min sizes) before `canPlace` and the number-uniqueness check. Resizing a wall into the other orientation (e.g. 200×16 → 16×200) is accepted because the short side is still 16.
- **Schema:** as specified, the schema doesn't check min sizes, wall thickness, in-room or overlap. Only the reducer enforces those.
- **`findFreeSpot`:** each ring's candidates are tried nearest first (Euclidean), so "nearest free spot" holds inside a ring too. Worst case (4000×4000 room fully covered by 300 objects, result `null`) is about 330 ms on a desktop. Normal cases return almost immediately.
- **Tooling:** `@vitest/coverage-v8@^5.1.2` matches vitest 5.1.2. The coverage config excludes `*.test.ts` and the shared test fixture `lib/pattern/fixtures.test-utils.ts`. Coverage is 100% lines on `lib/pattern` + `lib/export`.
- **Still open (from the plan note above):** the specs for 004 and 005 still describe `addGuest {tableId,name,note?}`, so the owner should update them to `addGuest {tableId, guest:{id,name,note?}}`.

## Manual QA
Reviewed 2026-12-13 against `ba0a6ca...e3f344c`. Every acceptance criterion was verified by automated checks (no FAIL):

| Acceptance criterion | Verdict | Evidence |
|---|---|---|
| All listed tests pass under `pnpm test` | PASS | `pnpm test:coverage` (runs `vitest run`): 9 files, 168 tests passed. Every case in "Tests to write first" has a matching test in `lib/pattern/*.test.ts` / `lib/export/*.test.ts`. |
| ≥ 95% line coverage on `lib/pattern` + `lib/export` | PASS | Coverage report: 100% lines (167/167), 99.53% statements, 98.25% branches. |
| No react/konva/react-konva/`@supabase/*`/docx imports | PASS | `grep -rnE "from ['\"](react\|konva\|react-konva\|@supabase/\|docx)" lib/pattern lib/export` found no matches. |
| Reducer never mutates its input and returns the same ref for every listed illegal action | PASS | `ops.test.ts` runs 47 illegal cases on deep-frozen docs (`toBe(input)`) plus a mutation-snapshot test. A throwaway probe also returned the same ref for Infinity/NaN coordinates, number 10000/NaN, a 51-guest `add`, an unknown key, a 16×16 wall, a NaN room and a table on a wall or NO SPACE area. Legal results still parse with `PatternDocSchema`. |
| English export byte-identical to PRD §7, labels from `t()` | PASS | The `guestList.test.ts` "PRD §7 fixture byte-for-byte" test uses the default labels; `defaultExportLabels()` matches the `t()` keys. |
| Public API signatures match the spec | PASS | `pnpm typecheck` is clean, and `tsconfig` includes the test files, which call every public function with the spec's signatures. |

Manual steps for the human: **none**. This task has no UI.

Uncertainties and observations (not defects):
1. **Empty-table layout** (`Table no. 3:` / `` / `Guests: 0` / ``) is the implementer's reading of PRD §7. **Confirmed by the owner (2026-12-13).**
2. **Wall resize can change orientation** (200×16 → 16×200 is accepted). It follows the "short side = 16" rule, but FR-08 says "resized along its length only". **Owner decision (2026-12-13): flipping is fine.** A wall resize may change its orientation, and no change is needed in 001 or 004.
3. After `pnpm test:coverage`, `pnpm lint` reports 2 warnings from the generated `coverage/` folder (it is in `.gitignore`, but ESLint doesn't ignore it). These are warnings, not errors. Consider adding `coverage/**` to the ESLint ignores in a later task.
4. Open from Notes: the 004/005 specs must use `addGuest {tableId, guest:{id,name,note?}}`. The owner updated those two files on purpose (2026-12-13).
