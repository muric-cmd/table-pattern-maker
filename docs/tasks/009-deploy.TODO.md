# 009: Deploy to Vercel + production smoke test

**Goal:** The app is live on a free Vercel URL, Google sign-in works there, and the full owner checklist passes on real phones.
**Depends on:** all of Phase A (000–008) · **Parallel with:** — · **PRD refs:** all Phase A FRs, NFR-03, §17

## Read first
- `docs/PRD.md` §13, §17
- `docs/SETUP.md`
- `node_modules/next/dist/docs/app/getting-started/deploying.md`
- `node_modules/next/dist/docs/app/guides/production-checklist.md`
- `node_modules/next/dist/docs/app/guides/environment-variables.md`

## Files
- `docs/SETUP.md` (add a "Deploy" section)
- `app/dev/**`: remove the debug "Add 100 tables" button and keep the production `notFound()` guard (or delete `app/dev` entirely)
- `README.md`: replace the boilerplate with a short project description, the run/test commands and links to `docs/`

## Spec
1. Pre-flight: `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e` are all green on `main`.
2. Check that `/dev/editor` returns 404 under `pnpm build && pnpm start`. (There is no `/test-login` route: 003 D9 logs in E2E users by cookie injection.)
3. Check that no secrets are committed (`git grep -n "service_role\|sb_secret"` finds nothing).
4. Write the manual Vercel steps below into SETUP.md.

## Out of scope
A custom domain, analytics, monitoring, CI (103).

## Tests to write first
- `e2e/prod-smoke.spec.ts`: it takes `BASE_URL` from the env and skips unless it is set. `/` shows the Google button, a bad `/v/xyz` shows the not-found text, and `/dev/editor` returns 404.

## Acceptance criteria
- [ ] `BASE_URL=https://<app>.vercel.app pnpm exec playwright test e2e/prod-smoke.spec.ts` passes.
- [ ] Every item in PRD §17 is checked by the owner on real phones.

## Definition of Done
`pnpm lint && pnpm typecheck && pnpm test && pnpm build`, plus the prod smoke test above.

## Manual steps (human)
1. Push the repo to GitHub. On vercel.com, sign up (Hobby, free) and use New Project → Import the repo (Next.js is auto-detected).
2. Environment Variables (Production): set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the **prod** Supabase project. Do **not** set `E2E_TEST_LOGIN`.
3. Deploy, and note the URL `https://<app>.vercel.app`.
4. Supabase (prod) → Auth → URL Configuration: set Site URL to `https://<app>.vercel.app` and add `https://<app>.vercel.app/**` to Redirect URLs. Keep the localhost entry.
5. Google Cloud → OAuth client → Authorized JavaScript origins: add `https://<app>.vercel.app`. The redirect URI stays the Supabase callback.
6. Run the PRD §17 checklist on two phones.
