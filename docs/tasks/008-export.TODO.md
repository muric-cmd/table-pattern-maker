# 008: Export .txt + .docx

**Goal:** One reusable component that downloads the guest list as .txt and .docx from a given doc, generated only from the creator's data.
**Depends on:** 001 · **Parallel with:** 003, 005 · **PRD refs:** FR-19, FR-20, FR-21, NFR-05, §7

## Read first
- `docs/PRD.md` §4 (FR-19…FR-21), §7
- `lib/export/guestList.ts`, `txt.ts`, `filename.ts` (from 001; reuse them, don't duplicate)
- `docx` npm README (Document, Paragraph, TextRun, numbering/bullets, `Packer.toBlob`)
- `node_modules/next/dist/docs/app/guides/lazy-loading.md`

## Files
- `lib/export/docx.ts`: `async buildDocxBlob(lines: string[], title: string): Promise<Blob>`
- `lib/export/download.ts`: `downloadBlob(blob, filename)` (creates an object URL, clicks an `<a download>`, then revokes it)
- `components/ExportButtons.tsx`: props `{ doc, title, includeNotes }`
- `lib/export/docx.test.ts`, `components/ExportButtons.test.tsx`
- `lib/i18n/en.ts` (export keys)

## Spec
- `ExportButtons` renders a single "Download guest list" button. Tapping it opens a small menu or dialog with two large choices: **Text file (.txt)** and **Word file (.docx)**.
- .txt: `toTxt(buildGuestList(doc, { includeNotes }))` → `new Blob([text], { type: 'text/plain;charset=utf-8' })` → `downloadBlob(..., exportFilename(title,'txt'))`. Prepend the UTF-8 BOM `﻿` so that Cyrillic names open correctly in Windows Notepad.
- .docx: `const { Document, Packer, Paragraph, TextRun } = await import('docx')` (lazy, so it is not in the initial bundle). Map the lines:
  - `Table no. …:` becomes a bold paragraph.
  - `- Name` becomes a bullet paragraph (strip the leading `- `).
  - `Guests: N` becomes a normal paragraph followed by an empty spacing paragraph.
  - `Total guests: N` becomes a bold paragraph.
  - The document title is the pattern title (Heading 1).
- `includeNotes` is decided by the caller: the creator always passes `true`, and the viewer passes `show_notes` (007). The component never fetches data itself.
- Show a loading state on the docx button while it is generating. If it fails, show the toast `t('export.failed')`.

## Out of scope
PDF, CSV, Excel, a layout image, emailing the file, choosing columns.

## Tests to write first
- `docx.test.ts`: build the blob for the PRD §7 fixture, unzip it (the `docx` package outputs a zip; use `jszip`, which is a dependency of `docx`, or add it as a dev dep) and read `word/document.xml`. It contains "Table no. 1 (Family):", "Ana (vegetarian)" and "Total guests: 3". With `includeNotes=false` it contains no "vegetarian".
- `ExportButtons.test.tsx`: clicking .txt calls `downloadBlob` (mocked) with filename `birthday-guest-list.txt` and content equal to the 001 fixture (after the BOM).

## Acceptance criteria
- [ ] Both files download on Android Chrome and iOS Safari (the human checks this).
- [ ] The .docx opens in Word and in Google Docs with correct bold text and bullets.
- [ ] The `docx` library is not in the first-load JS of `/` or `/v/[token]` (check the `pnpm build` output).

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build`

## Manual steps (human)
Open both files on a phone and on a PC after 006/007 integrate the button.
