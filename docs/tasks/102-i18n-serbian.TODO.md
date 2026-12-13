# 102: Serbian (Cyrillic) UI + language toggle (Phase B)

**Goal:** Every screen and the exported files are available in Serbian Cyrillic, switchable with one tap.
**Depends on:** 009 · **Parallel with:** 101 · **PRD refs:** FR-22, FR-24, §10 (A5)

## Read first
- `docs/PRD.md` §4 (FR-22, FR-24), §7, §10 A5
- `node_modules/next/dist/docs/app/guides/internationalization.md`
- `lib/i18n/en.ts`, `lib/i18n/index.ts`, `lib/export/guestList.ts`

## Files
- `lib/i18n/sr-Cyrl.ts`
- `lib/i18n/index.ts` (locale-aware `t`, `getLocale()` on the server, a `useT()` hook or provider on the client)
- `components/LanguageToggle.tsx` (in the landing, dashboard, editor and viewer headers)
- `app/layout.tsx` (`<html lang={locale}>`)
- `lib/export/guestList.ts` (labels passed in, not hard-coded)
- `lib/i18n/i18n.test.ts`, `e2e/i18n.spec.ts`

## Spec
- Locales: `en` and `sr-Cyrl`. Store the choice in the cookie `lang` (1 year, `SameSite=Lax`). The default comes from the `Accept-Language` header (`sr*` → `sr-Cyrl`, otherwise `en`). No URL prefixes, so routes stay the same.
- `LanguageToggle` is a small button showing `EN` / `СР`. Tapping it sets the cookie and calls `router.refresh()`.
- `sr-Cyrl.ts` must have **exactly** the same keys as `en.ts`, typed as `Record<MessageKey, string>`. Examples: "Додај округли сто", "Додај правоугаони сто", "Додај зид", "Додај површину", "НЕМА МЕСТА", "Додај госта", "Сачувано", "Подели".
- Export labels follow the current UI language (A5): `buildGuestList(doc, { includeNotes, labels })` with `labels = { table: 'Сто бр.', guests: 'Гости', total: 'Укупно гостију' }` for Serbian, giving `Сто бр. 1 (Породица):`. English output stays byte-identical to PRD §7.
- The canvas text (the NO SPACE tag) is also translated.
- Make sure the chosen font renders Cyrillic (check `app/layout.tsx` font subsets and include `cyrillic` / `cyrillic-ext`).

## Out of scope
Latin Serbian, other languages, translating user-entered content, a per-pattern language.

## Tests to write first
- `i18n.test.ts`: the `en` and `sr-Cyrl` key sets are equal. No `sr-Cyrl` value is empty. No Latin letters in `sr-Cyrl` values except allowed tokens (`.txt`, `.docx`, `Google`).
- Export test: the Serbian labels fixture matches. The English fixture is unchanged.
- `e2e/i18n.spec.ts`: toggle to СР on the landing page → the Google button text is in Cyrillic → reload keeps Cyrillic → `<html lang="sr-Cyrl">`.

## Acceptance criteria
- [ ] No English text remains anywhere in the UI when СР is selected (manual walkthrough).
- [ ] Exports downloaded in Serbian use the Cyrillic labels, and the .txt opens correctly in Windows Notepad (BOM from 008).

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm exec playwright test e2e/i18n.spec.ts`

## Manual steps (human)
Proofread `sr-Cyrl.ts` as a native speaker.
