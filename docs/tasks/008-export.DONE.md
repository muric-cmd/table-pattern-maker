# 008: Export PDF + Excel

**Goal:** One reusable **Export** button. It opens a bottom sheet where the user picks **PDF file** or **Excel file**, and the browser downloads `<title>-guest-list.pdf` or `.xlsx`. Both files show the PRD §7 guest list. They are built in the browser, only from the doc the caller passes in.
**Depends on:** 001 · **Parallel with:** 003, 005 · **Blocks:** 006, 007 · **PRD refs:** FR-19, FR-20, FR-21, NFR-02, NFR-05, §3.3, §7

> **Change of scope (owner decision, 2026-12-15):** PDF + Excel **replace** .txt + .docx. This task also updates the PRD and the other task specs to match (see "Files → Docs").

## User journey
1. The user finishes their pattern and taps **Export** (download icon and text) in the header.
2. A bottom sheet titled "Download guest list" opens with two large buttons: **PDF file** and **Excel file**.
3. They tap one. The button shows "Preparing…" while the file is built, and then the browser downloads it.
4. They open the file. It has the pattern title as a heading, followed by the §7 list: tables sorted by number, a bold "Table no. N (Name):" header, one guest per line, "Guests: N", and a bold "Total guests: N".

## Read first
- `docs/PRD.md` §3.3, §4 (FR-19…FR-21), §5 (NFR-02, NFR-05), §7
- `lib/export/guestList.ts`, `txt.ts`, `filename.ts` and their tests (from 001). Reuse them; don't duplicate the rules.
- `components/editor/TableSheet.tsx` (how this app uses the shadcn Drawer)
- `node_modules/next/dist/docs/app/guides/lazy-loading.md`
- `node_modules/next/dist/docs/app/guides/package-bundling.md` (how to check what's in a route's first-load JS in this Next version)
- READMEs of the **installed** versions of `pdfmake`, `write-excel-file`, `pdfjs-dist`, `jszip`. Their APIs changed between majors (for example pdfmake 0.2's `getBlob(cb)` vs 0.3's promise API, and the `write-excel-file` browser/node entry points). Don't trust memory.

## Decisions (planning Q&A, 2026-12-15)
| # | Question | Decision |
|---|---|---|
| D1 | Formats | **PDF + Excel only.** Drop .txt/.docx from the UI and remove the unused `docx` dependency. |
| D2 | PDF content | **Guest list only.** No drawing of the venue (PRD §3.3 still excludes layout image/PDF export). |
| D3 | Excel shape | **Mirror §7 row by row** in column A, one line per row, blank lines as empty rows. |
| D4 | Placement | **Reusable component only.** It is mounted on `/dev/editor` for testing. 006 mounts it in the editor header and 007 in the viewer. |
| D5 | PDF library | **pdfmake**, with its bundled Roboto (covers Serbian Latin č ć đ š ž and Cyrillic). |
| D6 | Excel library | **write-excel-file** (MIT, write-only, bold cells, Blob output). |
| D7 | Picker UI | **Bottom sheet** (existing shadcn `Drawer`) with two big buttons. |
| D8 | Trigger label | **"Export"** (download icon and text). The sheet title says "Download guest list". |
| D9 | Title line | **Yes, in both files.** PDF: a large bold title. Excel: a bold title in A1, then an empty row 2, then §7 from row 3. |
| D10 | PDF page | **A4 portrait**, footer "Page X of Y", no date. |
| D11 | Test depth | **Read the files back:** unzip the .xlsx (`jszip`) and extract the PDF text (`pdfjs-dist`), both dev deps, plus a Playwright download test. |
| D12 | Docs | The **008 implementer** updates the PRD and the 006/007/102 specs in the same branch. |

New dependencies approved by the owner in this planning step: `pdfmake` (+ `@types/pdfmake` if the installed version has no own types) and `write-excel-file` as deps; `jszip` and `pdfjs-dist` as **devDependencies** only. Remove `docx`.

## Included behavior
- `ExportButton` with props `{ doc: PatternDoc; title: string; includeNotes: boolean }`. It never fetches data. The caller decides `includeNotes` (FR-21): the creator passes `true`, and the viewer passes `show_notes`.
- The bottom sheet: the title "Download guest list", the description "Choose a file type.", and two full-width buttons at least 56 px tall. Each has an icon, a label and a short hint:
  - **PDF file**: "Best for printing and sharing"
  - **Excel file**: "Opens in Excel or Google Sheets"

  There is also a Close button. Focus handling comes from the shadcn Drawer.
- Generation runs in the browser. The library is loaded with `await import()` only when the user taps a choice, so nothing heavy is in any route's first-load JS.
- While a file is being built, the tapped button shows a spinner and "Preparing…", and both choices are disabled (no double downloads). When the download has started, the sheet closes.
- On any error, the sheet stays open, the buttons are enabled again, and one toast `t('export.failed')` appears ("Couldn't create the file. Try again."). It never fails silently.
- File names come from `exportFilename(title, 'pdf' | 'xlsx')` (for example `birthday-guest-list.pdf`).
- Edge cases follow §7 exactly: empty tables show `Guests: 0`, and a pattern with no tables gives the title + `Total guests: 0`. Unicode names (Serbian Latin and Cyrillic) render correctly in both files.

## Excluded behavior (Out of scope)
.txt and .docx export (removed by D1) · CSV · a layout image or a drawing of the venue in the PDF · a data-table / multi-sheet Excel layout · choosing columns · a date in the PDF · emailing or sharing the file from the app · a print button · server-side generation · remembering the last chosen format · mounting the button on `/patterns/[id]` (006) or `/v/[token]` (007) · Serbian export labels (102; labels stay injectable).

## Architecture & design
- **One source of truth for content.** Refactor `lib/export/guestList.ts` so that `buildGuestBlocks(doc, opts)` returns typed blocks:
  ```ts
  type GuestBlock =
    | { kind: 'tableHeader' | 'guest' | 'count' | 'total' | 'blank'; text: string };
  ```
  `text` is the exact §7 line (guests keep their leading `- `). `buildGuestList()` then becomes `buildGuestBlocks(...).map(b => b.text)`, and every existing 001 test must stay byte-for-byte green. The PDF and Excel builders use the `kind`, never string prefixes, so 102's translated labels can't break styling.
- **Pure → impure split** (rules stay in `lib/export/*`, the UI only calls them):
  - `lib/export/pdf.ts`
    - `buildPdfDefinition(blocks, title, opts)` is pure and returns a pdfmake document definition.
    - `buildPdfBlob(definition)` is async. It lazy-imports `pdfmake` and its vfs fonts and returns a `Blob` (`application/pdf`).
  - `lib/export/xlsx.ts`
    - `buildXlsxRows(blocks, title)` is pure and returns write-excel-file rows.
    - `buildXlsxBlob(rows)` is async. It lazy-imports `write-excel-file` and returns a `Blob` (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`).
  - `lib/export/exportFile.ts`
    - `exportGuestList(format, { doc, title, includeNotes })` joins blocks, builder, `exportFilename` and `downloadBlob`.
    - It is the single function the component calls, which keeps the component thin.
  - `lib/export/download.ts`: `downloadBlob(blob, filename)` creates an object URL, clicks a temporary `<a download>`, removes it, and revokes the URL on a **later** tick (`setTimeout` ≥ 1 s). Revoking at once breaks iOS Safari downloads.
- **PDF layout** (pdfmake):
  - Page: A4 portrait, 40 pt margins, default font Roboto 11 pt. `info.title` is the pattern title.
  - Title: bold, 18 pt, margin below.
  - `tableHeader`: bold, 13 pt.
  - `guest`: a real bullet list (`ul`). The text is shown **without** the leading `- `.
  - `count`: normal text with space after it. `blank` blocks become spacing, not empty paragraphs.
  - `total`: bold, 13 pt.
  - Footer: `t('export.pageOf', { page, total })` = "Page {page} of {total}", centred, 9 pt, grey.
  - A table header is never the last line on a page. Use pdfmake's `pageBreakBefore` (not `unbreakable`, which misbehaves when a table's list is longer than a page; 50 guests is allowed).
- **Excel layout** (write-excel-file):
  - One sheet, named `t('export.sheetName')` = "Guest list".
  - A1: the title, bold, 14 pt. Row 2 is empty.
  - From row 3, each block is one row in column A with the exact §7 text. `tableHeader` and `total` rows are bold. `blank` blocks are empty rows.
  - Column A is about 60 characters wide. Every cell is typed **String**, so a guest named `=1+1` or `+381…` stays literal text and never becomes a formula.
- **Bundle (NFR-05):** pdfmake + fonts (~1–2 MB) and write-excel-file must be lazy chunks only. They must not be in the first-load JS of `/`, `/patterns`, `/patterns/[id]` or `/dev/editor`. `ExportButton` itself is a light client component.
- **i18n (FR-22):** every visible string and every file label goes through `t()`. The existing `export.table` / `export.guests` / `export.total` keys stay.
- **`lib/export/txt.ts` stays.** `toTxt` is the canonical §7 renderer that the tests use as an oracle (`toTxt(lines)` must equal the text read back from the files). Record this in Notes so no one deletes it as dead code.

## Files
**Code**
- `lib/export/guestList.ts` (add `buildGuestBlocks`, keep `buildGuestList`) + `guestList.test.ts` (new block tests)
- `lib/export/filename.ts`: `ExportExtension = 'pdf' | 'xlsx'` + `filename.test.ts` (switch the txt/docx cases to pdf/xlsx)
- `lib/export/pdf.ts` + `pdf.test.ts`
- `lib/export/xlsx.ts` + `xlsx.test.ts`
- `lib/export/download.ts` + `download.test.ts`
- `lib/export/exportFile.ts` (+ covered by the component test)
- `components/export/ExportButton.tsx` + `ExportButton.test.tsx`
- `components/dev/DevEditorPlayground.tsx`: add `ExportButton` (title "Dev venue"), plus a "Notes in export" switch that sets `includeNotes`
- `lib/i18n/en.ts`, new keys:
  - `export.button` "Export"
  - `export.sheetTitle` "Download guest list"
  - `export.sheetDescription` "Choose a file type."
  - `export.pdf` "PDF file", `export.pdfHint` "Best for printing and sharing"
  - `export.excel` "Excel file", `export.excelHint` "Opens in Excel or Google Sheets"
  - `export.preparing` "Preparing…"
  - `export.failed` "Couldn't create the file. Try again."
  - `export.close` "Close"
  - `export.pageOf` "Page {page} of {total}"
  - `export.sheetName` "Guest list"
  - `dev.exportNotes` "Notes in export"
- `e2e/export.spec.ts`
- `package.json` / `pnpm-lock.yaml` (deps above; `pnpm remove docx`)

**Docs** (D12; wording changes only)
- `docs/PRD.md`:
  - §1, §2 (Viewer row), §3.1: ".txt and .docx" becomes "PDF and Excel".
  - §3.3: clarify that a **guest-list** PDF is in scope and a layout image/PDF is not.
  - FR-19 becomes "PDF export" and FR-20 becomes "Excel export" (contents per this spec). FR-21 "Both" stays.
  - NFR-05: `docx` becomes "pdfmake and write-excel-file".
  - §7: file names `-guest-list.pdf` / `.xlsx`, plus a short "Rendering" note (title line, bold rules, bullets in PDF, rows in Excel).
  - §9: stack (`docx` becomes `pdfmake`, `write-excel-file`).
  - §11: add **Q35**, "PDF + Excel replace .txt/.docx (2026-12-15)".
  - §15: rename the 008 row to "Export PDF + Excel".
  - §17: the download line becomes "PDF and Excel".
  - Version: 1.1.
- `CLAUDE.md`: "(.txt/.docx)" becomes "(PDF/Excel)", and the stack line changes `docx` to `pdfmake · write-excel-file`.
- `docs/tasks/006-editor-page-autosave.TODO.md`: `ExportButtons` becomes `components/export/ExportButton.tsx`.
- `docs/tasks/007-sharing-viewer.TODO.md`: same rename. E2E steps 3–4 download the **.xlsx** instead of .txt and check it for "vegetarian" (reuse the jszip reader from this task).
- `docs/tasks/102-i18n-serbian.TODO.md`: the AC "the .txt opens correctly in Windows Notepad (BOM from 008)" becomes "the PDF and Excel files show the Cyrillic labels correctly".

## Tests to write first
Shared fixture: `prdDoc` from `guestList.test.ts` (move it to `lib/pattern/fixtures.test-utils.ts`, or a new `lib/export/fixtures.test-utils.ts`, so all export tests share it).
- `guestList.test.ts`:
  - `buildGuestBlocks(prdDoc)` yields the kinds `tableHeader, guest, guest, blank, count, blank, tableHeader, guest, blank, count, blank, total`.
  - Its texts joined with `toTxt` equal the §7 fixture.
  - All existing tests stay green.
- `pdf.test.ts`:
  - `buildPdfDefinition`: the title is bold, 18 pt. Table headers and total are bold. The `ul` items are `["Ana (vegetarian)", "Marko"]` (no `- `). The page size is A4. The footer renders "Page 1 of 2".
  - `buildPdfBlob` read back with `pdfjs-dist` (legacy build for Node) has, in order: the title, "Table no. 1 (Family):", "Ana (vegetarian)", "Guests: 2", "Table no. 2:", "Total guests: 3".
  - With `includeNotes=false`, the text has no "vegetarian".
  - A doc with the guests "Đorđe Čavić" and "Рођендан" reads back exactly (this proves the embedded font).
  - The first bytes are `%PDF`.
- `xlsx.test.ts`:
  - `buildXlsxRows`: A1 is the title (bold), row 2 is empty, and the remaining cell texts equal `buildGuestList(prdDoc)` line by line. Only `tableHeader`/`total` rows are bold.
  - `buildXlsxBlob` unzipped with `jszip`: the sheet name is "Guest list", and the cell strings (via `sharedStrings.xml` / inline strings) contain "Table no. 1 (Family):", "- Ana (vegetarian)" and "Total guests: 3".
  - A guest named `=1+1` is stored as a string, with no `<f>` element in the sheet XML.
  - With `includeNotes=false`, there is no "vegetarian".
- `download.test.ts` (fake timers): it creates an object URL and clicks an anchor whose `download` equals the filename. The URL is not revoked synchronously, but is revoked after the timer.
- `ExportButton.test.tsx` (mock `exportGuestList` or the builders, and `downloadBlob`):
  - "Export" opens the sheet with both choices.
  - PDF calls `downloadBlob` with `birthday-guest-list.pdf`. Excel calls it with `birthday-guest-list.xlsx`.
  - `includeNotes` is passed through.
  - While pending, both choices are disabled and "Preparing…" is shown.
  - A rejected build shows the toast `export.failed` once, and the sheet stays open.
- `e2e/export.spec.ts` (mobile + desktop projects, `/dev/editor`, reusing the `e2e/helpers` canvas/sheet helpers like `guests.spec.ts`):
  1. Add 2 tables. Give table 1 the name "Family" and the guests Ana (note "vegetarian") and Marko. Give table 2 the guest Jovan.
  2. Export → PDF file: `page.waitForEvent('download')`. `suggestedFilename()` is `dev-venue-guest-list.pdf`. The pdfjs text contains the §7 lines, including "Ana (vegetarian)".
  3. Export → Excel file: the filename is `dev-venue-guest-list.xlsx`. The jszip cell strings equal the title + §7 lines.
  4. Turn "Notes in export" off → export Excel → there is no "vegetarian".

## Acceptance criteria
- [ ] Tapping **Export** opens a bottom sheet with **PDF file** and **Excel file**. Each has an icon, a label and a hint, and is at least 44 px tall (target 56 px). Everything works at 390 px, at 915×412 and on desktop.
- [ ] The PDF downloads as `<slug>-guest-list.pdf`. It is A4 and shows the bold title, bold table headers, bulleted guests, "Guests: N", a bold "Total guests: N" and "Page X of Y". The content equals §7 (unit and E2E read-back).
- [ ] The Excel file downloads as `<slug>-guest-list.xlsx`, with one sheet "Guest list". A1 is the bold title, row 2 is empty, and from row 3 column A matches the §7 lines one per row, with bold table headers and total (unit and E2E read-back).
- [ ] Notes appear only when `includeNotes` is true. Empty tables show `Guests: 0`. No tables gives only the title + `Total guests: 0`.
- [ ] Serbian Latin (Đorđe Čavić) and Cyrillic (Рођендан) names display correctly in both files.
- [ ] Cells are always text: a guest named `=1+1` is not a formula.
- [ ] During generation the choices are disabled with "Preparing…". A failure shows exactly one `export.failed` toast and never fails silently.
- [ ] `pdfmake`, its fonts and `write-excel-file` are not in the first-load JS of `/`, `/patterns`, `/patterns/[id]` or `/dev/editor`. Verify with the method from the installed `package-bundling.md` and record the evidence in Notes.
- [ ] `docx` is removed from `package.json`. No .txt/.docx export code or UI remains (`toTxt` stays only as the §7 oracle).
- [ ] The PRD, CLAUDE.md and the 006/007/102 specs are updated as listed under "Files → Docs".
- [ ] Manual (human): both files download and open on a PC (PDF viewer, Excel, Google Sheets) and on Android Chrome / iOS Safari (after deploy, per owner preference).

## Implementation steps
1. Branch `task/008-export` from `master`. Record `git rev-parse HEAD` in `## Notes`.
2. `pnpm add pdfmake write-excel-file` · `pnpm add -D jszip pdfjs-dist` (+ `@types/pdfmake` if needed) · `pnpm remove docx`. Read the installed READMEs and note the exact API versions in Notes.
3. Move the PRD fixture into a shared test util. Write all the "Tests to write first" (units + e2e) and watch them fail.
4. Refactor `guestList.ts` → `buildGuestBlocks`. Keep the 001 tests green.
5. `filename.ts` → `pdf | xlsx`.
6. `xlsx.ts` (pure rows → lazy blob), then `pdf.ts` (pure definition → lazy blob, `pageBreakBefore`, footer).
7. `download.ts`, then `exportFile.ts`.
8. i18n keys, then `components/export/ExportButton.tsx` (Drawer, loading/disabled state, toast). Mount it in `DevEditorPlayground` with the notes switch.
9. Run `pnpm build` and check the first-load JS of the routes (NFR-05). Record the evidence.
10. Make the doc updates (PRD v1.1, CLAUDE.md, 006/007/102).
11. DoD + `pnpm exec playwright test e2e/export.spec.ts`. Write the final report.

## Prerequisite work
- 001 is `.DONE.md` ✓. No database or Supabase changes are needed.
- Start from `master`: the current branch `task/006-editor-page-autosave` must wait, because 006 depends on 008.
- Network access for `pnpm add`.

## Risks / things to verify (record outcomes in Notes)
- **pdfmake API and versions.** The vfs fonts import shape and the blob API differ between 0.2 and 0.3, so follow the installed README. If the browser build can't run under Vitest/jsdom, generate the read-back PDF in the test with pdfmake's Node API, using the **same** `buildPdfDefinition` output and the same Roboto vfs. Write that down as a deviation.
- **write-excel-file entry points** (browser vs node). Apply the same rule: test the shared `buildXlsxRows` output through the entry point that works in Vitest.
- **iOS Safari** may open the PDF in a preview instead of saving it. That is acceptable (the user can Share → Save to Files). Note it for Manual QA.
- **Bundle checks:** Next 16's `next build` output may not print first-load sizes. Use the method from the installed docs.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/export.spec.ts`

## Manual steps (human)
1. On a PC, open `/dev/editor` (`pnpm dev`). Add tables and guests, including one with a note and one Cyrillic name. Export a PDF and open it, then export Excel and open it in Excel **and** in Google Sheets (upload). Check the title, bold rules, bullets/rows and the total.
2. After 006/007 mount the button, and after deploy (owner preference), repeat on Android Chrome and iOS Safari.

## Notes
- Starting Git revision: `b654485c6ffc0a2b5410f152a1ef3062cf07a309` (branch `task/008-export`, created from `master` at that commit).
- **Installed versions and APIs** (read from the installed READMEs / sources):
  - `pdfmake` 0.3.16 (+ `@types/pdfmake` 0.3.6 as a dev dep; pdfmake ships no types). 0.3 API: `createPdf(def).getBlob()` returns a **Promise** (no callback). The browser build is `pdfmake/build/pdfmake` and the fonts `pdfmake/build/vfs_fonts` (a CJS `module.exports = vfs`), registered with `pdfMake.addVirtualFileSystem(vfs)`. The default client fonts already map Roboto (bold = Roboto-Medium).
  - `write-excel-file` 4.1.17: `import writeExcelFile from "write-excel-file/browser"`, `writeExcelFile(rows, { sheet, columns }).toBlob()`. The browser entry zips in a Web Worker (fflate).
  - `pdfjs-dist` 6.5.438 (legacy build `pdfjs-dist/legacy/build/pdf.mjs` for Node; clean up with `loadingTask.destroy()`, `PDFDocumentProxy.destroy` is gone) and `jszip` 3.10.2, both dev deps. `docx` removed.
- **Risk outcome: no deviation needed.** The pdfmake **browser** build and `write-excel-file/browser` both run under Vitest, so `pdf.test.ts` and `xlsx.test.ts` read back the real output of `buildPdfBlob` / `buildXlsxBlob` (not the Node APIs). Those two files use `// @vitest-environment node` (Node's own `Blob`/workers); everything else stays on jsdom.
- **Shared fixture:** `prdDoc` / `PRD_FIXTURE` moved to `lib/export/fixtures.test-utils.ts` (plus a `unicodeDoc` with Đorđe Čavić / Рођендан). The file readers (`readPdfPages`, `readXlsx`) live in `lib/export/readback.test-utils.ts`, use only relative imports, and are shared by Vitest and `e2e/export.spec.ts`. 007 should reuse `readXlsx`.
- **`lib/export/txt.ts` stays on purpose.** `toTxt` is no longer used by any export, but it is the canonical PRD §7 renderer that the tests use as the oracle. Don't delete it as dead code. `buildGuestList()` also stays (the 001 tests, and `buildGuestBlocks(...).map(b => b.text)`).
- `GUEST_PREFIX` (`"- "`) is exported from `guestList.ts`; the PDF strips exactly that from `guest` blocks (chosen by `kind`), so translated labels (102) can't break styling.
- `ExportButton` reuses `components/dashboard/PendingIcon.tsx` (003) for the spinner (imported, not changed). A `useRef` guard stops a second tap that lands before the disabled state renders. Closing the sheet mid-build is allowed; the download still starts when the file is ready.
- The sheet is always a bottom sheet (D7), also at 915×412: its content (title + two 56 px choices) fits in 85dvh, unlike the table sheet's side panel.
- `/dev/editor`: the top bar now wraps (`flex-wrap`) so the extra switch and Export fit at 390 px. The dev title "Dev venue" is a constant, not an i18n key (dev page only, it is file content, not UI text).
- `e2e/export.spec.ts` has its own small "add a table and fill its sheet" helper instead of importing from `guests.spec.ts` (005 owns that file and its helpers are local to it).
- **NFR-05 evidence** (method from the installed `package-bundling.md` / CLI docs: `pnpm next analyze --output --snapshot export-008`, then `pnpm next analyze export --snapshot export-008 > graph.jsonl`, then a script summing `part` records per chunk group). Results, 2026-12-15:
  - `/`, `/patterns`, `/patterns/[id]`: no `pdfmake`, `vfs_fonts`, `write-excel-file` or `fflate` module in **any** chunk group (bootstrap or render-dependent).
  - `/dev/editor`: they appear **only** in `async` groups triggered by the `import()` calls: `pdfmake/build/pdfmake.js` ≈ 313 KB gz, `pdfmake/build/vfs_fonts.js` ≈ 471 KB gz, `write-excel-file/browser` ≈ 42 KB gz (with fflate). The page's render-dependent group (`DevEditorPlayground`) has none of them.
- **Doc changes beyond the listed ones** (needed so nothing still points at .txt/.docx; wording only):
  - PRD §10 cut order: ".docx" → "Excel" and "the viewer and .txt export must ship" → "the viewer and PDF export must ship".
  - PRD §3.3 also keeps "image" in the exclusion, so it reads "an image or PDF of the layout/venue drawing".
  - 102 "Tests": the allowed Latin tokens in `sr-Cyrl` values change from `.txt`, `.docx`, `Google` to `PDF`, `Excel`, `Google`, because the new labels "PDF file" / "Excel file" / "Google Sheets" keep those brand words.
- Manual QA (owner, per the AC): iOS Safari may open the PDF in a preview instead of saving it. That is acceptable (Share → Save to Files).

## Manual QA
Review 2026-12-16: no FAIL. Verified by the reviewer: `pnpm typecheck`, `pnpm lint`, `pnpm test` (25 files, 352 tests) green; a throwaway script read back the real PDF/XLSX files (A4 595×842 pt, title/headers/total in Roboto-Medium = bold, `Guests: 0` for an empty table, bold cell styles, column A width 60, all cells shared strings); the existing `.next` build output (newer than every source file) has no pdfmake / fonts / write-excel-file code in any first-load chunk of `/`, `/patterns`, `/patterns/[id]`, `/dev/editor`. The steps below are what only a person in a browser can confirm.

**Owner status (2026-12-16):** desktop test passed. Mobile (steps 8–9) runs after deploy.

1. `pnpm dev`, open `/dev/editor` on a PC at desktop size. Tap **Export** (download icon + "Export"). → A bottom sheet "Download guest list" / "Choose a file type." opens with **PDF file** ("Best for printing and sharing") and **Excel file** ("Opens in Excel or Google Sheets"), each with an icon, plus a **Close** button that closes the sheet.
2. In DevTools device mode, repeat step 1 at 390×844 and at 915×412 (landscape). → The sheet fits on screen (scroll if needed), both choices are full width and clearly taller than a finger (≈56 px), nothing is cut off, and Close works.
3. Add two tables. Name table 1 "Family" with guests Ana (note "vegetarian") and Marko; give table 2 the guest Рођендан; add a third table with no guests; add a guest named `=1+1` somewhere. Leave "Notes in export" on.
4. Export → **PDF file**. → The button briefly shows a spinner and "Preparing…", both choices are disabled, then `dev-venue-guest-list.pdf` downloads and the sheet closes. Open it in a PDF viewer: A4 portrait; large bold "Dev venue" title; bold "Table no. 1 (Family):"; guests as bullets ("Ana (vegetarian)", "Marko"); "Guests: 2"; the empty table shows "Guests: 0"; Cyrillic renders (no boxes); bold "Total guests: N"; footer "Page 1 of 1"; no date.
5. Export → **Excel file**. → `dev-venue-guest-list.xlsx` downloads. Open it in Excel **and** upload it to Google Sheets: one sheet "Guest list"; A1 = bold "Dev venue"; row 2 empty; from row 3 one §7 line per row in column A (guests as "- Ana (vegetarian)"); table headers and total bold; `- =1+1` shows as literal text, not a calculated value; Cyrillic correct; no repair/corruption warning.
6. Turn "Notes in export" off, export both files again. → Neither file contains "vegetarian"; Ana appears as "Ana" / "- Ana".
7. Failure path: reload `/dev/editor` (so the export code isn't cached yet), set DevTools → Network → **Offline**, tap Export → PDF file. → Exactly one toast "Couldn't create the file. Try again." appears, the sheet stays open, both choices are enabled again, no file downloads. Go back online and retry → the file downloads.
8. After 006/007 mount the button and after deploy: repeat steps 4–6 on **Android Chrome**. → Both files download and open (e.g. in Drive / Sheets / a PDF viewer) with the same content.
9. Same on **iOS Safari**. → Both files are created; Safari may open the PDF in a preview instead of saving it, which is acceptable (Share → Save to Files).
