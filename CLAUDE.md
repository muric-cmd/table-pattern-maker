@AGENTS.md

# Table Pattern Maker: agent context

## What this is
A mobile-first web app. A creator draws a venue, places tables and seats guests, then shares a view-only link.
Viewers (no account) tap tables to see guests and download the guest list (PDF/Excel).
- Source of truth: `docs/PRD.md`
- Work breakdown: `docs/tasks/` (status in the file extension: `.TODO` → `.REWORK` / `.QA` → `.DONE`)
- Prompts (Plan / Implement / Review): `docs/PROMPTS.md`
- Users have only ever used Paint and a browser, so simplicity beats features.

## How you work here (1 agent = 1 task)
1. You are assigned exactly ONE task file, `docs/tasks/<ID>-*.TODO.md` (or `.REWORK.md`, where you fix its `## Review findings`). That file is your whole scope.
   Record the starting Git revision (`git rev-parse HEAD`) in the file's `## Notes` before changing anything.
2. Before coding, read: this file → `AGENTS.md` → `docs/PRD.md` → your task file → every doc in its "Read first".
3. Next.js is 16.5.1. Do not trust memory; check `node_modules/next/dist/docs/`.
   (Examples: `proxy.ts` replaces `middleware.ts`, and route `params` are async.)
4. Write the "Tests to write first" BEFORE implementing.
5. Never build anything in PRD §3.3 "Out of scope" or the task's "Out of scope".
6. If something is ambiguous or contradicts the PRD, STOP and ask. Do not guess.
7. Record any deviation or new assumption in a `## Notes` section at the end of your task file.
8. Don't modify files owned by other tasks unless your task lists them.
9. Only start a task whose dependencies are all `.DONE.md`. Never rename task files yourself. The reviewer and the human do that.
10. Testing split: the implementer writes the tests and runs the full DoD. The reviewer only runs fast checks (see `docs/PROMPTS.md`).

## Stack (all free; add no other dependencies without asking)
- Next.js 16.5.1 App Router, React 19, TypeScript (strict), Tailwind 4
- shadcn/ui (`components/ui/*`); don't hand-roll dialogs, drawers or switches
- Supabase (Google auth, Postgres + RLS) via `@supabase/ssr`
- konva + react-konva (client-only, `next/dynamic` with `ssr:false`)
- zod · pdfmake · write-excel-file · Vitest + Testing Library · Playwright

## Architecture rules
- Every rule (placement, collisions, numbering, limits, export format) lives in pure TS in `lib/pattern/*` and `lib/export/*`. UI only calls these functions and never re-implements them.
- `editorReducer(doc, action)` returns the SAME reference for an illegal action. The UI treats that as a rejection (snap back + toast).
- The editor component is controlled: `{ doc, onChange, readOnly }`. The viewer reuses it with `readOnly`.
- Server-side writes: use Server Actions, call `supabase.auth.getUser()`, validate with zod, then write.
- Security:
  - RLS on every table, and no anon table access. Viewers use only `rpc('get_shared_pattern')`.
  - Never use a service-role key.
  - Notes are stripped in SQL, never in the client.
- All user-facing text goes through `t()` from `lib/i18n`. Never hard-code strings.

## UX rules (mobile-first, "Paint-level" users)
- Design at 390 px wide first, then check landscape (915×412) and desktop.
- Touch targets ≥ 44 px. Buttons show an icon AND a text label. Use plain words.
- Every gesture has a visible button alternative (zoom +/−/Fit, Rotate 90°, Delete).
- Rejected actions always give feedback (visible snap back + short toast). Never fail silently.
- Destructive actions need a confirm dialog.

## Code style
- TypeScript strict, no `any`. Use named exports. Components in PascalCase files.
- Use Server Components by default; add `'use client'` only where interaction needs it.
- Tests sit next to the code (`*.test.ts(x)`). E2E specs go in `e2e/`.
- Write small functions, add no dead code, and leave no TODOs (write them in Notes instead).

## Commands
- `pnpm dev`: dev server. Run `pnpm dev -H 0.0.0.0` to test on a phone over LAN.
- `pnpm test` (Vitest) · `pnpm e2e` (Playwright) · `pnpm lint` · `pnpm typecheck` · `pnpm build`

## Definition of Done (must be green before you report)
`pnpm lint && pnpm typecheck && pnpm test && pnpm build`, plus your task's Playwright spec.

## Git
- Work on branch `task/<ID>-<slug>` (e.g. `task/001-domain-logic`).
- Commit messages: `feat(001): ...`, `test(001): ...`, `fix(001): ...`.
- Never push, merge or force anything unless asked.
- Use **pnpm** only (never npm or yarn).
- Supabase MCP is read-only and connected to the **dev** project. Never run writes or migrations through it, and never connect it to production.
- Never commit `.env*.local`. If `next dev` rewrote `AGENTS.md`, commit it with your work.

## Final report (always end with this)
- Task ID + status (done / blocked), and the starting Git revision
- Files changed
- Tests added
- DoD command output (summary)
- Notes, open issues, and anything the human must do manually
