# 103: Full E2E suite + CI (Phase B)

**Goal:** One reliable Playwright suite that covers every FR on mobile portrait, mobile landscape and desktop, running automatically on every push.
**Depends on:** 101, 102 · **Parallel with:** — · **PRD refs:** FR-01…FR-24, §17

## Read first
- `docs/PRD.md` §4, §17
- All existing `e2e/*.spec.ts` and `e2e/helpers/*`
- `node_modules/next/dist/docs/app/guides/testing/` (Playwright)
- `node_modules/next/dist/docs/app/guides/ci-build-caching.md`

## Files
- `e2e/fixtures.ts` (logged-in fixtures `asA` and `asB`, a fresh pattern per test, cleanup via the dev Supabase project)
- `e2e/full-flow.spec.ts` (the PRD §17 checklist as one test)
- Refactor the existing specs to use the fixtures. Delete duplicated setup.
- `.github/workflows/ci.yml`
- `docs/SETUP.md` (CI secrets section)

## Spec
- Fixtures: create a pattern through the UI or the server action for each test, and delete every pattern owned by the test users after each test (through the dev project and the test user's own session, so RLS still applies and no service key is needed).
- `full-flow.spec.ts` automates every PRD §17 item except the real Google login (it uses the A8 email test user).
- Coverage matrix: add a table in `e2e/README.md` mapping each FR-xx to its spec(s). Every FR must have at least one row.
- CI (`ci.yml`, GitHub Actions, free tier): on push/PR, `pnpm/action-setup` + Node LTS (`cache: pnpm`) → `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build` → `pnpm exec playwright install --with-deps chromium` → `pnpm e2e`. Supabase dev env comes from repository secrets. Upload the Playwright HTML report as an artifact on failure.
- Shared test users (from 003): `e2e/dashboard.spec.ts` deletes **all** of user A's patterns before each test and runs serially (`--workers=1`). Signing out through the app revokes that user's session everywhere (Supabase `signOut` default scope), so the helper must `forgetSession()` after it. In the full suite, either run `dashboard.spec.ts` in its own serial project ordered before or after the others, or give it a dedicated test user (e.g. a user C plus `E2E_USER_C_*` keys). Never let it run in parallel with another spec that uses A.
- Reuse `loginAs()`, `deleteAllPatterns()` and `createPatternAs()` from `e2e/helpers/` (003) when building `e2e/fixtures.ts`. Don't add a second login mechanism.
- Flakiness: no `waitForTimeout`. Use web-first assertions. Set `retries: 2` in CI only.

## Out of scope
Visual regression testing, load testing, cross-browser beyond Chromium (WebKit optional only if it is free and stable).

## Tests to write first
This task *is* tests. Start by writing `e2e/README.md` with the FR → spec matrix and fill in the gaps.

## Acceptance criteria
- [ ] `pnpm e2e` passes locally three times in a row (no flakes).
- [ ] The CI workflow is green on GitHub.
- [ ] Every FR-01…FR-24 appears in the coverage matrix.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e`, plus a green CI run.

## Manual steps (human)
Add the GitHub repository secrets `E2E_SUPABASE_URL`, `E2E_SUPABASE_KEY`, `E2E_USER_A_EMAIL`, `E2E_USER_A_PASSWORD`, `E2E_USER_B_EMAIL`, `E2E_USER_B_PASSWORD`.
