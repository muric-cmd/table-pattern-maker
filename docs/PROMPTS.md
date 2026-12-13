# Prompts: Plan → Implement → Review

Each prompt runs in a **fresh** agent session started in the repo root, so `CLAUDE.md` and `AGENTS.md` load automatically.

## Task file lifecycle
```
000-name.TODO.md ──Implement──► Review ─┬─ any FAIL ─► 000-name.REWORK.md ──Implement──► Review …
                                        └─ no FAIL ──► 000-name.QA.md ──(human runs Manual QA)──► 000-name.DONE.md
```
- `.DONE.md` is renamed **by you** after every Manual QA step passes. A task may start only when all its dependencies are `.DONE.md`.
- One task = one branch `task/<ID>-<slug>`. Merge it after the task reaches `.DONE.md`.

---

## 1. Plan
**When to use:** all 13 specs already exist in `docs/tasks/*.TODO.md`. Use Plan only to **refine** an existing spec before implementing it, or to create a **new** task. Tell it which file to start from.

```
Plan the {000} task for my Table Pattern Maker (docs/PRD.md; existing spec, if any: docs/tasks/{000-TASK_NAME}.TODO.md).

The desired journey is:
{XXX → YYY → ZZZ → QQQ}

{MORE EXPLANATION HERE}

Produce a bounded task specification containing:
- Included and excluded behavior.
- Acceptance criteria.
- Relevant architecture and design decisions.
- Implementation steps.
- Any prerequisite work.

Ask me 12 questions (use AskUserQuestion) to get to shared understanding of the task.

Present the plan before implementing. Do not edit code. Just save the plan in MD file.
```
Save to `docs/tasks/{000-TASK_NAME}.TODO.md` (overwrite the old spec if refining it).

---

## 2. Implement
**When to use:** for a `.TODO.md`, or again for a `.REWORK.md` after a failed review (the agent fixes the "Review findings").

```
Implement docs/tasks/{000-TASK_NAME.TODO.md}

Record the starting Git revision and keep the work scoped to this task.

Keep the accepted requirements intact. If implementation reveals a product decision or architectural conflict, explain it before changing the agreement.
```
The project rules in `CLAUDE.md` apply. In particular:
- write the "Tests to write first" before implementing
- run the full Definition of Done, including the task's Playwright spec
- record the starting revision (`git rev-parse HEAD`) and any deviations in `## Notes`

---

## 3. Review
**When to use:** after Implement reports done. It must run in a fresh session, not the implementer's.

```
Review docs/tasks/{000-TASK_NAME.TODO.md}

Read the accepted specification and the relevant project rules, then inspect the diff for this task and whatever surrounding code you need to understand it. Do not edit the implementation. Do not change the acceptance criteria.

Return one verdict per acceptance criterion:
- PASS — you verified it. Name the evidence: the check output, the Supabase query result, or the unit test you ran. Reading the code is not evidence.
- MANUAL — the code looks correct but only a human clicking can confirm it. Write the exact steps and the expected result.
- FAIL — a defect. Give the affected behavior, severity, evidence, and reproduction steps.
- NOT VERIFIED — you could not determine it. Say why.

You may run `pnpm typecheck`, `pnpm lint`, existing unit tests, Supabase MCP queries, and one throwaway `scripts/verify.ts` that you delete afterward. Nothing slower. Do not create a test suite.

Keep confirmed defects separate from uncertainties. Do not resolve an uncertainty by assuming.

Then:
- Any FAIL → append a "## Review findings" section to the task file and rename it to .REWORK.md
- No FAIL → append a "## Manual QA" section with the numbered MANUAL steps and rename to .QA.md
```
Project specifics for the reviewer:
- **The diff:** start from the starting revision in the task's `## Notes`, e.g. `git diff <rev>...HEAD`.
- **Unit tests:** `pnpm test` (Vitest). **Throwaway script:** `pnpm verify` runs `scripts/verify.ts`, which is git-ignored. Delete it afterwards.
- **Supabase MCP** is read-only and connected to the **dev** project only (setup: `002-supabase-auth` manual step 6). Use it for RLS, RPC and schema checks.
- **Not allowed:** `pnpm build`, Playwright and `pnpm e2e` count as "slower". A criterion that only a browser can prove is MANUAL, even if the implementer reports that its E2E test passed.
