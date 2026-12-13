# Tasks: one agent per task

Each `<ID>-<slug>.TODO.md` file in this folder is a self-contained spec for **one** AI agent. The file extension shows its status: `.TODO` → `.REWORK` / `.QA` → `.DONE`. Agents never work on two tasks, and they never build anything outside their task.

## Run order
```
Phase A (tonight)
[000] ──► [001 ∥ 002 ∥ 004] ──► [003 ∥ 005 ∥ 008] ──► [006] ──► [007] ──► [009]

Phase B (after the event)
[101 ∥ 102] ──► [103]
```
`∥` means these tasks can run at the same time in separate agents. Use separate git branches or worktrees and merge each one before starting the next group.

| ID | File | Depends on |
|---|---|---|
| 000 | `000-foundations.TODO.md` | — |
| 001 | `001-domain-logic.TODO.md` | 000 |
| 002 | `002-supabase-auth.TODO.md` | 000 |
| 004 | `004-canvas-editor.TODO.md` | 000 (uses the 001 API; see the file) |
| 003 | `003-dashboard.TODO.md` | 002 |
| 005 | `005-table-guests-sheet.TODO.md` | 001, 004 |
| 008 | `008-export.TODO.md` | 001 |
| 006 | `006-editor-page-autosave.TODO.md` | 003, 004, 005, 008 |
| 007 | `007-sharing-viewer.TODO.md` | 002, 006, 008 |
| 009 | `009-deploy.TODO.md` | all Phase A |
| 101 | `101-undo-redo.TODO.md` | 009 |
| 102 | `102-i18n-serbian.TODO.md` | 009 |
| 103 | `103-e2e-suite.TODO.md` | 101, 102 |

## Human prerequisites (do these first, in parallel with 000)
Follow the manual steps in `002-supabase-auth.TODO.md`: create the Supabase project(s), the Google OAuth client and `.env.local`. Agents cannot click through the Google Cloud or Supabase dashboards for you.

## Workflow per task (prompts in `docs/PROMPTS.md`)
1. *(Optional)* **Plan**: refine the spec with 12 questions. It saves to the same `.TODO.md`.
2. **Implement** `docs/tasks/<ID>-<slug>.TODO.md` in a fresh session on branch `task/<ID>-<slug>`.
3. **Review** in another fresh session. It renames the file:
   - any FAIL → `.REWORK.md`, then run **Implement** again on the `.REWORK.md` file and **Review** again
   - no FAIL → `.QA.md`, with a numbered `## Manual QA` section
4. **You** do the Manual QA steps. When they all pass, rename the file to `.DONE.md` and merge the branch.

A task may start only when every task it depends on is `.DONE.md`.

## Task file template
Every task file has these sections: **Goal · Depends on · Parallel with · PRD refs · Read first · Files · Spec · Out of scope · Tests to write first · Acceptance criteria · Definition of Done · Manual steps (human)**.

## Definition of Done (all tasks)
```
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```
The **implementer** also runs the task's own Playwright spec when one is listed: `pnpm exec playwright test e2e/<spec>.spec.ts`.
The **reviewer** runs only the fast checks allowed in the Review prompt (no build, no Playwright).
