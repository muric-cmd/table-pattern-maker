# 009: Deploy to Vercel + production smoke test

**Goal:** The app runs on a free `https://<app>.vercel.app` URL backed by its own **prod** Supabase project. Google sign-in works there, a daily keep-alive stops Supabase Free from pausing, a production smoke spec passes against the live URL, and the owner signs off PRD §17 on two real phones.
**Depends on:** all of Phase A (000–008, all `.DONE.md`) · **Parallel with:** — · **Blocks:** 101, 102 · **PRD refs:** all Phase A FRs, NFR-03, NFR-04, §8, §12, §13, §17

## Journey
1. **You (human), before the agent starts:** create the prod Supabase project, then import the GitHub repo into Vercel from today's `master` (all of Phase A is already merged and pushed). Set the two prod env vars, deploy, and wire the Vercel URL into Supabase and Google. Sign in once on the live URL to prove OAuth works.
2. **Agent** on branch `task/009-deploy`: writes the smoke spec and the keep-alive tests first, then the small code and docs changes. It runs the DoD and runs the smoke spec against a local production build and against the live URL.
3. **Review** → `.QA.md`.
4. **You:** merge `task/009-deploy` into `master` and push. Vercel redeploys production. Run the smoke spec against prod, check the cron job, and walk through §17 on two phones. Then rename the file to `.DONE.md`.

## Read first
- `docs/PRD.md` §8, §12, §13, §17
- `docs/SETUP.md` (especially "Production (done in task 009)")
- `docs/tasks/003-dashboard.DONE.md` D9 (there is no `/test-login`; E2E logs in by cookie injection on **dev** only)
- `docs/tasks/004-canvas-editor.DONE.md` Notes ("For 009": the "Add 100 tables" button)
- `docs/tasks/007-sharing-viewer.DONE.md` Notes ("For 009": `/v/[token]` is dynamic, and Next adds its own `noindex` on not-found)
- `playwright.config.ts`, `e2e/auth.spec.ts` (the Google-button request check to copy), `e2e/smoke.spec.ts`
- `app/v/[token]/page.tsx` (how it calls `get_shared_pattern`), `lib/supabase/server.ts`, `lib/supabase/env.ts`, `proxy.ts`, `lib/auth/routes.ts`
- `components/dev/DevEditorPlayground.tsx`, `lib/i18n/en.ts` (`dev.add100`)
- `node_modules/next/dist/docs/app/getting-started/deploying.md`
- `node_modules/next/dist/docs/app/guides/production-checklist.md`
- `node_modules/next/dist/docs/app/guides/environment-variables.md` (`NEXT_PUBLIC_*` values are **inlined at build time**)
- `node_modules/next/dist/docs/app/getting-started/route-handlers.md` ("With Cache Components": a GET handler is prerendered unless it reads runtime data)
- `node_modules/next/dist/docs/app/api-reference/functions/connection.md`

## Decisions (planning Q&A, 2026-12-21)
| # | Question | Decision |
|---|---|---|
| D1 | Which Supabase project does production use? | **A new, separate prod project** on the Free plan (the second free slot). Google is the only provider and **Email stays off**. Run `0001_patterns.sql` by hand in its SQL Editor. Dev keeps its E2E users. The Supabase MCP stays on dev only. |
| D2 | Regions | **Leave the defaults** for both Supabase and Vercel. No `regions` in `vercel.json`, and no region changes in the dashboards. |
| D3 | How Vercel deploys | **Git integration: auto-deploy production from `master` only. Preview deployments are turned off** (Settings → Git → Ignored Build Step, or the equivalent toggle). No build ever runs without the prod env vars. The dev Supabase project gets no Vercel URLs. |
| D4 | Order of work | **Deploy `master` first.** The human does the manual steps on today's `master` before the agent starts. The agent's changes reach production when the human merges 009. |
| D5 | `/dev/editor` playground | **Drop the "Add 100 tables" button only.** Remove the button, its handler, the `DEBUG_TABLES` constant and the `dev.add100` string. Keep the playground, its production `notFound()` guard and `DevTestHooks`, because the editor, guests and export E2E specs depend on them. |
| D6 | Prod smoke checks | **The three from the old spec plus a few public checks** (list below). None of them signs in: production is Google-only. |
| D7 | Smoke browser profiles | **All three projects:** mobile, mobile-landscape and desktop, as in the local suite. |
| D8 | Launch cleanup | **Rewrite the README and delete the five unused boilerplate SVGs** in `public/` (`file`, `globe`, `next`, `vercel`, `window`). Keep the default favicon. Add no meta description. |
| D9 | §17 sign-off | **Two real phones:** the creator on phone 1, and the viewer in a private window on phone 2, both on the public prod URL (no hotspot needed). |
| D10 | Supabase Free pausing | **Add a daily keep-alive.** A Vercel Cron job (free on Hobby, at most once a day) calls `GET /api/keep-alive`, which makes one `get_shared_pattern` RPC call. This is a new route, so the PRD gets a §8 row and a Q38 entry. |
| D11 | Who pushes and merges | **The human.** The agent commits on `task/009-deploy` only and never pushes. The human merges into `master` and pushes, which triggers the production deploy. |
| D12 | Existing dev data | *(Default, not asked; override if wrong.)* **Production starts empty.** Nothing is copied from dev. The owner rebuilds the real venue in prod during or after §17. |

## Included behavior

### 1. Production smoke spec: `e2e/prod-smoke.spec.ts`
- Skips itself (`test.skip(!process.env.BASE_URL, …)`) when `BASE_URL` is unset, so `pnpm e2e` is unchanged.
- Uses no login helper and no `.env.test.local`. It only touches public behavior.
- Checks:
  1. `GET /` → 200, and the "Continue with Google" button is visible.
  2. Clicking it sends the browser to `https://<ref>.supabase.co/auth/v1/authorize` with provider `google`. Stub that request and check only the first hop, as in `e2e/auth.spec.ts`. When `BASE_URL` is **not** localhost, the `<ref>` must **not** be the dev ref `juitvdkutbszprujluuu`. That proves Vercel was built with the prod env vars.
  3. `/patterns` while signed out → ends on `/` with the Google button.
  4. `/v/xyz` → "This link is off or doesn't exist." is visible, and the page's robots meta contains `noindex`. Tolerate Next's own not-found `noindex` (007 Notes).
  5. `/dev/editor` → status 404.
  6. `GET /auth/signout` → 405.
  7. `GET /api/keep-alive` → 200 with JSON `{ "ok": true }`.
- Runs in all three Playwright projects (D7).

### 2. `playwright.config.ts`: a BASE_URL mode
- `BASE_URL` set → `use.baseURL = BASE_URL`, **no `webServer`**, and `testMatch` limited to `prod-smoke.spec.ts`. That way a stray `BASE_URL=… pnpm e2e` can never point the dev-only specs at production.
- `BASE_URL` unset → exactly today's behavior: `http://localhost:3000` plus `pnpm dev` as the webServer. `prod-smoke` is still collected but skips.

### 3. Keep-alive: `app/api/keep-alive/route.ts` + `vercel.json`
- `export async function GET()`: `await connection()` so it is never prerendered at build, then `createClient()` from `lib/supabase/server`. It calls `supabase.rpc('get_shared_pattern', { p_token: 'keep-alive' })`, which always returns `null` and touches no real data.
  - No error → `200 { ok: true }`. An RPC `error` or a thrown exception → `503 { ok: false }`. The route never leaks the error text.
  - The response carries `Cache-Control: no-store`.
- Public, with **no secret** (no `CRON_SECRET`). It does exactly what any visitor to `/v/<bad-token>` already does, so a public route costs nothing and saves an env var. `proxy.ts` runs on it and changes nothing (`authRedirect` returns `null`).
- `vercel.json` (new, crons only): `{ "crons": [{ "path": "/api/keep-alive", "schedule": "0 6 * * *" }] }`. Daily, which is the Hobby maximum. Vercel runs crons only on **production** deployments.
- It is not user-facing, so there are no i18n strings. The JSON body is machine-readable only.

### 4. Remove the debug fill (D5)
- `components/dev/DevEditorPlayground.tsx`: delete the "Add 100 tables" button, its handler and `DEBUG_TABLES`. `lib/i18n/en.ts`: delete `dev.add100`.
- `/dev/editor` keeps working under `pnpm dev` and returns 404 under `pnpm build && pnpm start` and on Vercel.

### 5. Docs and cleanup
- `README.md`: replace the create-next-app text with a one-paragraph description, the live URL placeholder, the `pnpm` commands from `CLAUDE.md` (dev, test, e2e, lint, typecheck, build, plus the prod smoke command) and links to `docs/PRD.md`, `docs/SETUP.md` and `docs/tasks/README.md`. Use pnpm only.
- `public/`: delete `file.svg`, `globe.svg`, `next.svg`, `vercel.svg` and `window.svg`. First confirm with grep that nothing references them.
- `docs/SETUP.md`: turn "Production (done in task 009)" into a numbered **"Deploy (production)"** section. It covers the manual steps below, plus how to run the smoke spec, how to check the cron job, how to see and resume a paused Supabase project, and the rule that changing a `NEXT_PUBLIC_*` value in Vercel needs a **Redeploy** (values are inlined at build).
- `docs/PRD.md` → **v1.4** (2026-12-21):
  - version row
  - §8: add `/api/keep-alive` | public | "Daily Vercel Cron ping that keeps Supabase Free from pausing"
  - §11: add **Q38** "Deploy: separate prod Supabase project, auto-deploy master with previews off, daily keep-alive cron, debug fill removed"
  - §12: change the "Supabase Free pauses" mitigation to "daily keep-alive cron (Q38); resume by hand if it still pauses"

## Out of scope
A custom domain · analytics, monitoring or alerting · CI (103) · Preview deployments, or Vercel URLs on the dev project (D3) · region tuning or `regions` in `vercel.json` (D2) · security headers or other `next.config.ts` changes · a new favicon, meta description or Open Graph image (D8) · deleting `/dev/editor`, `DevTestHooks` or `window.__konva` (D5) · a `CRON_SECRET` or any other new env var · copying dev data to prod (D12) · Supabase CLI, Vercel CLI or automated migrations · any change to FR behavior · undo/redo (101), Serbian (102) · anything in PRD §3.3.

## Tests to write first
- `e2e/prod-smoke.spec.ts`: the seven checks above (§1).
- `app/api/keep-alive/route.test.ts` (Vitest, mock `@/lib/supabase/server` and `next/server`'s `connection`):
  - `{ data: null, error: null }` → 200, `{ ok: true }`, `Cache-Control: no-store`. The RPC is called once with `('get_shared_pattern', { p_token: 'keep-alive' })`.
  - `{ error: {…} }` → 503, `{ ok: false }`, and the error message is not in the body.
  - The RPC throws → 503, `{ ok: false }`.
- `vercel.test.ts` at the repo root (or `lib/deploy/vercel.test.ts`; record the choice): reads `vercel.json`. It has exactly one cron, its `path` is `/api/keep-alive`, and its `schedule` runs at most once a day (fixed minute and hour fields, `*` for the rest).

## Acceptance criteria
- [ ] **AC1 Prod DB:** a separate prod Supabase project exists. `0001_patterns.sql` ran there, `supabase/tests/rls.sql` printed `PASS`, Google is enabled and Email is **off**. *(human)*
- [ ] **AC2 Live:** `https://<app>.vercel.app` serves the app, built from `master` by the Git integration. Preview deployments are off. Vercel has exactly two env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, both prod). *(human)*
- [ ] **AC3 OAuth:** on the live URL, Continue with Google → `/patterns` with an empty dashboard, and Sign out → `/`. *(human)*
- [ ] **AC4 Smoke:** after 009 is merged and deployed, `BASE_URL=https://<app>.vercel.app pnpm exec playwright test e2e/prod-smoke.spec.ts` passes in all three projects.
- [ ] **AC5 Config modes:** with `BASE_URL` unset, `pnpm e2e` behaves as before (it starts `pnpm dev` and `prod-smoke` skips). With `BASE_URL` set, only `prod-smoke` runs and no dev server starts.
- [ ] **AC6 Keep-alive:** the route unit tests pass, and `pnpm build` lists `/api/keep-alive` as dynamic (not prerendered). After deploy, Vercel → Settings → Cron Jobs lists `/api/keep-alive` daily, and a manual "Run" returns 200. *(last part human)*
- [ ] **AC7 Debug fill gone:** no "Add 100 tables" and no `dev.add100` remain (`git grep -n "add100\|Add 100\|DEBUG_TABLES"` finds only task docs). `/dev/editor` still works under `pnpm dev`, and the editor, guests and export specs stay green. `/dev/editor` is 404 in production (covered by AC4).
- [ ] **AC8 No secrets:** `git grep -n -i "service_role\|sb_secret"` matches only task docs that quote the command, `git ls-files | grep -i "\.env"` shows only `.env.local.example`, and `vercel.json` holds no secrets.
- [ ] **AC9 Cleanup:** the README is rewritten (pnpm only, links to docs), the five SVGs are deleted and nothing references them, and `pnpm build` is green.
- [ ] **AC10 Docs:** SETUP.md has the numbered Deploy section (manual steps, Redeploy rule, smoke command, cron check, pause/resume), and the PRD is v1.4 with the §8, §11 Q38 and §12 changes.
- [ ] **AC11 Sign-off:** every PRD §17 item is checked by the owner on **two real phones** against the prod URL. *(human)*

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build`, plus:
- `pnpm e2e` (full local suite, BASE_URL unset) stays green, especially the editor, guests and export specs (D5).
- `pnpm build && pnpm start` in one terminal, then `BASE_URL=http://localhost:3000 pnpm exec playwright test e2e/prod-smoke.spec.ts` passes. The dev-ref check is skipped on localhost.
- The same spec run against the live URL **before merge**: everything passes except check 7 (`/api/keep-alive` is 404 until 009 is deployed). Record the result in Notes. The full pass against prod is AC4, after merge.

## Implementation steps (agent)
1. `git switch -c task/009-deploy` from `master`. Record `git rev-parse HEAD` in `## Notes`. Confirm the human finished the "Before the agent" manual steps (ask for the live URL if Notes doesn't have it).
2. Read everything in "Read first".
3. Write the tests first: `e2e/prod-smoke.spec.ts`, `app/api/keep-alive/route.test.ts` and the `vercel.json` test. Commit `test(009): …`.
4. `playwright.config.ts`: the BASE_URL mode (§2).
5. `app/api/keep-alive/route.ts` + `vercel.json` (§3). Check in the `pnpm build` output that the route is dynamic.
6. Remove the debug fill (§4).
7. README, `public/` SVGs, SETUP.md Deploy section, PRD v1.4 (§5).
8. Run the DoD above. Commit `feat(009): …` and `docs(009): …`. Include `AGENTS.md` if `next dev` rewrote it. **Do not push** (D11).
9. Write Notes: the starting revision, the live URL, the pre-merge smoke result, where the vercel test lives, and any Vercel build quirk (pnpm or Node version).

## Prerequisites and manual steps (human)

### Before the agent starts (on today's `master`)
1. **Supabase prod project:** supabase.com → New project (Free, default region). Note its URL (`https://<prod-ref>.supabase.co`) and its **publishable** key. Never copy a secret or service-role key.
2. Prod SQL Editor → run all of `supabase/migrations/0001_patterns.sql`, then `supabase/tests/rls.sql`. Expect `PASS: …`.
3. Prod → Authentication → Providers: **Google on**, with the same Client ID and secret as dev. Check that **Email is off**.
4. Google Cloud → the existing OAuth client → Authorized redirect URIs: **add** `https://<prod-ref>.supabase.co/auth/v1/callback` (keep the dev one). Check that the consent screen is **Published**.
5. **Vercel:** sign up (Hobby) → New Project → Import `muric-cmd/table-pattern-maker` → production branch `master`. Next.js is auto-detected.
   - Before the first deploy, set Environment Variables (Production): `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the **prod** project. Add nothing else (no `E2E_*`).
   - Node.js version (Settings → Build): the newest offered, closest to local `node -v` (26.x).
   - If the build log shows the wrong pnpm version or a lockfile error, add the env var `ENABLE_EXPERIMENTAL_COREPACK=1` (the repo pins `pnpm@12.29.0` in `packageManager`) and redeploy. Write this down in Notes.
6. Deploy and note the URL `https://<app>.vercel.app`. Turn off **Preview deployments** (D3).
7. Prod Supabase → Authentication → URL Configuration: Site URL `https://<app>.vercel.app`, and Redirect URLs `https://<app>.vercel.app/**`. No localhost entry is needed on the prod project.
8. Google Cloud → the same OAuth client → Authorized JavaScript origins: **add** `https://<app>.vercel.app`.
9. On the live URL: Continue with Google → `/patterns` → Sign out → `/`. Paste the live URL into this file's `## Notes` for the agent.

### After review (`.QA.md`)
10. Merge `task/009-deploy` into `master` and push. Wait for the Vercel production deploy to go green.
11. `BASE_URL=https://<app>.vercel.app pnpm exec playwright test e2e/prod-smoke.spec.ts` → all pass (AC4).
12. Vercel → Settings → Cron Jobs: `/api/keep-alive` is listed. Click **Run** and check that the log shows 200 (AC6).
13. Run the PRD §17 checklist on two phones (AC11). Then rename this file to `.DONE.md`.
14. *(Follow-up, not blocking)* About 8 days later, check that the prod Supabase dashboard shows no "paused" banner. If it paused anyway, resume it and note that the keep-alive isn't counted as activity.

## Risks
| Risk | Mitigation |
|---|---|
| `NEXT_PUBLIC_*` vars missing or wrong at build time | They are set before the first deploy (step 5). Smoke check 2 fails if the bundle points at dev. `supabaseEnv()` throws loudly if they are missing. Redeploy after any change. |
| OAuth redirect mismatch on prod | Steps 4, 7 and 8, plus the sign-in check in step 9, all happen before the agent starts (D4). |
| Vercel's pnpm/Node differs from local (pnpm 12, Node 26) | The corepack env var fallback and the Node version setting (step 5). |
| Keep-alive not counted as activity by Supabase | Follow-up check in step 14. Manual resume stays documented in SETUP.md. |
| `BASE_URL` accidentally points the dev-only specs at prod | `testMatch` limits BASE_URL mode to `prod-smoke` (§2). |

## Notes
**Starting Git revision:** `898ad8048a2789d7f9cea5fc59f52e8174a8a414` (`master`, branched to `task/009-deploy` on 2026-12-21).

**Pre-implementation manual steps 1–9: done 2026-12-21 (owner + Claude in the in-app browser).**
- Live URL: `https://table-pattern-maker.vercel.app` (Vercel project `table-pattern-maker`, team "muric-cmd's projects", Hobby). The first production deploy was built from `929890c`, so the `f2dd06f` plan commit was not deployed.
- Prod Supabase: the already-existing, empty project "Table Pattern Maker" (`imquxzbrorekzfbyrhli`, eu-west-1, org "Code M") was reused instead of creating a new one (owner's choice; the account was near the free-project limit).
  - `0001_patterns.sql` ran.
  - `rls.sql` printed `PASS: all RLS and get_shared_pattern checks succeeded`.
  - Google is ENABLED and Email is DISABLED.
  - Site URL is `https://table-pattern-maker.vercel.app`. Redirect URLs: only `https://table-pattern-maker.vercel.app/**`.
- Google OAuth client "Web client 1":
  - JS origins: `http://localhost:3000` and `https://table-pattern-maker.vercel.app`.
  - Redirect URIs: the dev and prod Supabase callbacks.
  - The same client secret as dev is used, pasted by the owner.
  - The consent screen is still **Testing** (not Published). The owner's sign-in works. Publishing is an open owner decision.
- Vercel:
  - Env vars, both Production only, both "Sensitive": `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
  - Node.js 26.x. The build worked without the corepack fallback.
  - Previews are off via Settings → Build and Deployment → Ignored Build Step = "Only build production".
  - The Supabase integration was **not** added.
- Verified live:
  - `/` returns 200 with the Google button.
  - `/v/xyz` shows "This link is off or doesn't exist." plus `noindex`.
  - `/dev/editor` returns 404.
  - `/patterns` while signed out returns 307 to `/`.
  - GET `/auth/signout` returns 405.
  - Continue with Google goes through `imquxzbrorekzfbyrhli.supabase.co`, and owner sign-in lands on an empty `/patterns`.

**Implementation (agent, 2026-12-21, branch `task/009-deploy`):**
- **Where the vercel test lives:** `vercel.test.ts` at the repo root, next to `vercel.json`. It reads the file with `fs` (not a JSON import), so it checks the real file on disk.
- **Keep-alive route:** `app/api/keep-alive/route.ts`. `pnpm build` lists it as `ƒ /api/keep-alive` (dynamic). On a 503 it logs only the error `code`, never the message (same as the viewer). The unit test runs in the `node` Vitest environment (`// @vitest-environment node`) so it uses Node's real `Response`.
- **Smoke spec, localhost rule:** the "not the dev ref" check is skipped when `BASE_URL`'s host is `localhost`, `127.0.0.1` or `[::1]`. A first draft checked `page.url()` instead, which fails because the browser has already gone to Supabase by then; fixed in the `feat(009)` commit.
- **Smoke spec, check 4:** it reads every `meta[name="robots"]` tag and passes if any one contains `noindex` (the viewer layout and Next's not-found can both add one).
- **Playwright config:** `BASE_URL` counts as set only when non-empty. In BASE_URL mode `testMatch` is `/prod-smoke\.spec\.ts$/` and there is no `webServer`.
- **README:** shows the real live URL instead of a placeholder, since it was known. The prod smoke command is given in PowerShell (the owner's shell); SETUP.md gives both PowerShell and Bash. Note that `$env:BASE_URL` stays set in that PowerShell window, so the README command clears it afterwards (a leftover value would only make `pnpm e2e` run the smoke spec, never point dev specs at prod).
- **`public/`:** (the deletions landed in the `feat(009)` commit, not `docs(009)`) after deleting the five SVGs the folder is empty, so Git no longer tracks it. The favicon is `app/favicon.ico`, which is untouched.
- **SETUP.md:** the old "Production (done in task 009)" checklist became "## 9. Deploy (production)": the one-time steps as actually done (incl. "Only build production" for previews), the Redeploy rule, shipping, the smoke command, the cron check, and pause/resume.
- **PRD v1.4:** version row, §8 `/api/keep-alive` row, §11 Q38, §12 Supabase-pause mitigation. No FR changed.
- **Vercel build quirks:** none so far (per the pre-implementation notes: Node 26.x, no corepack fallback needed). `vercel.json` has never been deployed yet, so whether Hobby accepts the cron is confirmed only after merge (AC6).
- **Pre-merge smoke run against the live URL** (`BASE_URL=https://table-pattern-maker.vercel.app`, today's prod built from `929890c`): **18 passed, 3 failed**. The 3 failures are check 7 in each project: `/api/keep-alive` returns 404 because 009 isn't deployed yet, as the DoD expects. Check 2 passed on the live URL, so the bundle points at the prod ref, not dev.
- **Local production build smoke** (`pnpm build && pnpm start`, `BASE_URL=http://localhost:3000`): **21 passed** (7 checks × 3 projects).
- **Open owner decision (carried over):** the Google consent screen is still in **Testing**. Until it is Published, only listed test users can sign in on prod, which matters for the §17 run if phone 1 uses a different Google account.
- **Full local `pnpm e2e` (BASE_URL unset, dev server started by Playwright):** 125 passed, 23 skipped (the 21 prod-smoke tests skip as intended, plus existing skips), 2 failed. Both failures were in `share.spec.ts` ([desktop] "share, view, notes, regenerate…" and [mobile] "10. editor header…"). Re-run with `--last-failed`, both passed. This is the known caveat from 006/007 Notes (`dashboard.spec.ts` deletes user A's patterns while `share.spec.ts` runs in parallel), not a 009 change. The editor, guests and export specs were all green (D5).
- **DoD:** `pnpm lint` exit 0 · `pnpm typecheck` exit 0 · `pnpm test` 35 files / 446 tests passed · `pnpm build` green, `/api/keep-alive` listed as `ƒ` (dynamic).

## Review (2026-12-21)
Diff reviewed: `898ad80...2dfc749` (merge-base with `master` = `898ad80`; the two earlier 009 commits only touch this file).

**Checks run:** `pnpm typecheck` → exit 0 · `pnpm lint` → exit 0 · `pnpm test` → 35 files / 446 tests passed (incl. `app/api/keep-alive/route.test.ts` 3/3 and `vercel.test.ts` 2/2) · Supabase MCP (dev `juitvdkutbszprujluuu`, read-only transaction as `anon`): `get_shared_pattern('keep-alive') is null` → `true` · throwaway `scripts/verify.ts` (deleted): loaded `playwright.config.ts` in three modes, plus public GETs and a bundle scan of the live URL · `git grep` checks for AC7/AC8/AC9. Not run (too slow for review): `pnpm build`, `pnpm start`, Playwright.

| AC | Verdict | Evidence / reason |
|---|---|---|
| AC1 Prod DB | MANUAL | The Supabase MCP is dev-only by rule, so the prod project can't be queried. Manual QA 1. |
| AC2 Live | MANUAL (bundle part PASS) | verify script: live `GET /` → 200. The 11 JS chunks on `/` contain the prod ref `imquxzbrorekzfbyrhli` and **not** the dev ref, so Vercel inlined the prod values. Vercel settings (Git source, previews off, exactly two env vars) need the dashboard. Manual QA 2. |
| AC3 OAuth | MANUAL | Real Google sign-in. Manual QA 3. |
| AC4 Smoke | MANUAL | Can only run after merge and deploy. Pre-merge live state from the verify script: `/api/keep-alive` → 404 (expected, not deployed), `/dev/editor` → 404, `/v/xyz` → 200. Manual QA 5. |
| AC5 Config modes | MANUAL (config part PASS) | verify script: `BASE_URL` unset or `""` → `baseURL http://localhost:3000`, `webServer 'pnpm dev'`, no `testMatch`. `BASE_URL=https://table-pattern-maker.vercel.app` → that `baseURL`, `testMatch /prod-smoke\.spec\.ts$/`, **no** `webServer`. All three projects in both modes. Whether `prod-smoke` actually reports as skipped needs a Playwright run. Manual QA 4. |
| AC6 Keep-alive | MANUAL (unit part PASS) | `route.test.ts` 3/3 passed (200 `{ok:true}` + `no-store` + one RPC call with `p_token: 'keep-alive'`; 503 `{ok:false}` with no error text; 503 on throw). The dev RPC returns `null` for that token. `.next/app-path-routes-manifest.json` has `/api/keep-alive`, and `.next/prerender-manifest.json` doesn't list it. **But** that build (14:37) is the implementer's and is older than the `feat(009)` commit (14:39), so it is supporting evidence only. Build output, cron listing and the manual Run: Manual QA 4, 6. |
| AC7 Debug fill gone | MANUAL (grep part PASS) | `git grep -n "add100\|Add 100\|DEBUG_TABLES"` → hits only in `docs/tasks/004-canvas-editor.DONE.md` and `docs/tasks/009-deploy.TODO.md`. `/dev/editor` under `pnpm dev` and the editor/guests/export specs need Playwright. Manual QA 4. |
| AC8 No secrets | PASS | `git grep -n -i "service_role\|sb_secret"` → only task docs that quote the command (002, 007, 009). `git ls-files \| grep -i "\.env"` → only `.env.local.example`. `vercel.json` holds only the `crons` entry. |
| AC9 Cleanup | MANUAL (grep part PASS) | `git ls-files public` → empty (the five SVGs are gone). `git grep -E "(file\|globe\|next\|vercel\|window)\.svg"` → only this task file's own spec line. README has no npm/yarn/bun and links `docs/PRD.md`, `docs/SETUP.md` and `docs/tasks/README.md`. A green `pnpm build` wasn't run in review. Manual QA 4. |
| AC10 Docs | PASS | `grep` on `docs/SETUP.md`: `## 9. Deploy (production)` with numbered steps 1–9 plus `### Changing an env var needs a Redeploy`, `### Production smoke test` (PowerShell + Bash commands), and `### Keep-alive cron` (check + pause/resume). `grep` on `docs/PRD.md`: line 5 is v1.4 (2026-12-21), line 159 is the §8 `/api/keep-alive` row, line 216 is Q38, and line 227 is the new §12 mitigation. |
| AC11 Sign-off | MANUAL | Two real phones. Manual QA 8. |

**Confirmed defects:** none.

**Uncertainties (not resolved, not assumed):**
- Whether Next/Vercel keeps the route's own `Cache-Control: no-store` on the live response. The unit test checks the `Response` object only, and the smoke spec doesn't check headers. Manual QA 6 checks it.
- Whether Supabase counts the keep-alive RPC as activity. The task already tracks this (step 14).
- The Google consent screen is still in **Testing** (owner decision, carried over). The phone-1 account for §17 must be a listed test user or the screen must be Published.
- Deviation accepted as recorded in Notes: the README shows the real live URL instead of a placeholder.

## Manual QA
1. **AC1:** Supabase dashboard → prod project `imquxzbrorekzfbyrhli` → SQL Editor → run `supabase/tests/rls.sql`. **Expected:** `PASS: all RLS and get_shared_pattern checks succeeded`. Then Authentication → Sign In / Providers. **Expected:** Google enabled and Email disabled.
2. **AC2:** Vercel → project `table-pattern-maker` → Settings → Git: production branch `master`. Build and Deployment → Ignored Build Step: "Only build production". Environment Variables: **exactly** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, both Production, with the URL being `https://imquxzbrorekzfbyrhli.supabase.co`. **Expected:** all three as listed, and nothing else.
3. **AC3:** In a desktop browser, open `https://table-pattern-maker.vercel.app` → Continue with Google → pick the owner account. **Expected:** you land on `/patterns` with an empty dashboard. Tap Sign out. **Expected:** you're back on `/` with the Google button.
4. **AC5 / AC6 build / AC7 / AC9 (before merge, local):** In a fresh terminal with `BASE_URL` unset, run `pnpm build`. **Expected:** green, and the route list shows `ƒ /api/keep-alive` (dynamic, not `○`). Then run `pnpm e2e`. **Expected:** the dev server starts, the editor, guests and export specs pass, and every `prod-smoke.spec.ts` test shows as **skipped**. Then `pnpm dev`, open `http://localhost:3000/dev/editor`. **Expected:** the editor loads, with the Read-only and Notes-in-export switches and Export, and **no** "Add 100 tables" button.
5. **AC4 (after merge):** Merge `task/009-deploy` into `master`, push, and wait for the Vercel production deploy to go green. Then in PowerShell: `$env:BASE_URL="https://table-pattern-maker.vercel.app"; pnpm exec playwright test e2e/prod-smoke.spec.ts; Remove-Item Env:BASE_URL`. **Expected:** 21 passed (7 checks × mobile, mobile-landscape, desktop), and no dev server starts.
6. **AC6 (after merge):** Vercel → Settings → Cron Jobs. **Expected:** `/api/keep-alive` is listed with schedule `0 6 * * *`. Click **Run**, then open its logs. **Expected:** status 200. In PowerShell: `curl.exe -i https://table-pattern-maker.vercel.app/api/keep-alive`. **Expected:** `HTTP/... 200`, a `Cache-Control` header containing `no-store`, and body `{"ok":true}`.
7. **Pause follow-up (about 2026-12-29, not blocking):** prod Supabase dashboard. **Expected:** no "paused" banner. If it paused, resume it and record that in Notes (task step 14).
8. **AC11:** If phone 1 uses a Google account other than the owner's, first add it as a test user or Publish the consent screen. Then walk through every PRD §17 item with phone 1 as the creator and phone 2 as the viewer in a private window, both on `https://table-pattern-maker.vercel.app`. **Expected:** every item checks off. Then rename this file to `.DONE.md`.

## Owner QA result (2026-12-21)
- The owner reported Manual QA passed, and the task is marked done.
- At commit time, `task/009-deploy` was not yet merged into `master`, and the live `GET /api/keep-alive` still returned 404. So steps 5 (prod smoke, 21 tests) and 6 (Cron Jobs listing, manual Run, `no-store` header) run right after the merge and deploy. If either fails, reopen 009.
- Step 7 (pause check, about 2026-12-29) remains a non-blocking follow-up.
