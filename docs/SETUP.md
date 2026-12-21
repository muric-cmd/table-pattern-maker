# Setup

How to get Table Pattern Maker running against the **dev** Supabase project (`juitvdkutbszprujluuu`), and how the **production** deploy is set up (task 009, section 9).

Never use a service-role or secret key anywhere. The app only needs the project URL and the **publishable** key, and both are public by design.

## 1. Google Cloud Console (OAuth client)
1. Create a project (or reuse one), then go to **APIs & Services → OAuth consent screen**.
   - User type **External**, app name "Table Pattern Maker", your support email.
   - Scopes: `openid`, `email`, `profile`.
   - **Publish app** (otherwise only listed test users can sign in).
2. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URI: `https://juitvdkutbszprujluuu.supabase.co/auth/v1/callback`
3. Copy the **Client ID** and **Client secret**. The secret goes only into Supabase, never into this repo.

## 2. Supabase (dev): Google provider
**Authentication → Sign In / Providers → Google**: enable it and paste the Client ID and Client secret. Save.

## 3. Supabase (dev): URL configuration
**Authentication → URL Configuration**:
- Site URL: `http://localhost:3000`
- Redirect URLs: add `http://localhost:3000/**`
- For testing on a phone over Wi-Fi, also add `http://<LAN-IP>:3000/**` (and the same origin in Google's "Authorized JavaScript origins"), then run `pnpm dev -H 0.0.0.0`.

## 4. Local env
```sh
cp .env.local.example .env.local
```
The dev URL and publishable key are already filled in. `.env*.local` files are git-ignored. Never commit them.

## 5. Database migration (by hand, no Supabase CLI)
1. Supabase → **SQL Editor** → new query → paste all of `supabase/migrations/0001_patterns.sql` → **Run**. It is safe to run again.
2. New query → paste all of `supabase/tests/rls.sql` → **Run**.
   - Expected: no error, and the last result says `PASS: all RLS and get_shared_pattern checks succeeded`.
   - Any `FAIL n: …` error names the broken check. The script always rolls back, so it leaves no data behind.

### What the RLS check proves
| Check | Meaning |
|---|---|
| 1 | A signed-in user can create a pattern, and it is owned by them (`owner_id` default `auth.uid()`). |
| 2 | They cannot create a pattern owned by someone else. |
| 3 | Another user can't see, change or delete it. |
| 4 | `anon` (no session) gets "permission denied" on the table. |
| 5 | `get_shared_pattern` returns `null` while sharing is off, and for a wrong token. |
| 6 | With sharing on and notes hidden, no `note` key is returned; names, object order, walls and the room stay intact. |
| 7 | With "Show notes" on, notes are returned. |

### Quick read-only verification (Supabase MCP or SQL editor)
```sql
select relrowsecurity from pg_class where oid = 'public.patterns'::regclass;          -- true
select policyname, roles, cmd from pg_policies where tablename = 'patterns';          -- 4 rows, all {authenticated}
select has_table_privilege('anon', 'public.patterns', 'select');                      -- false
select has_function_privilege('anon', 'public.get_shared_pattern(text)', 'execute');  -- true
```

## 6. Test users for E2E (needed by task 003, can be done now)
1. Dev project → **Authentication → Sign In / Providers → Email**: enable it.
2. **Authentication → Users → Add user** twice (email + password, "Auto confirm user" on).
3. Put them in `.env.test.local` (git-ignored):
   ```
   E2E_SUPABASE_URL=https://juitvdkutbszprujluuu.supabase.co
   E2E_SUPABASE_KEY=<dev publishable key>
   E2E_USER_A_EMAIL=...
   E2E_USER_A_PASSWORD=...
   E2E_USER_B_EMAIL=...
   E2E_USER_B_PASSWORD=...
   ```
The app itself never shows an email/password form, and it has **no test-login route**. Email sign-in exists only for automated tests on **dev**.

How E2E login works: `loginAs(page, 'A' | 'B')` (`e2e/helpers/login.ts`) reads `.env.test.local`, signs in with email/password inside the Playwright process (`@supabase/ssr`, in-memory cookie jar), and copies the resulting auth cookies into the browser context. It refuses to run if `E2E_SUPABASE_URL` is not the dev URL from `.env.local.example`, and it names any missing `E2E_*` key. `.env.local` must point at the same dev project, or the app won't accept the cookies.

Run the dashboard spec on its own, serially (it deletes all of user A's patterns before each test):
```
pnpm exec playwright test e2e/dashboard.spec.ts --workers=1
```

## 7. Supabase MCP
The MCP is connected **read-only** to the **dev** project. Never run writes or migrations through it, and never connect it to production.

## 8. Run it
```sh
pnpm dev
```
Open `http://localhost:3000`, tap **Continue with Google**, pick an account, and you should land on `/patterns` with "Signed in as …". **Sign out** returns you to `/`.

---

## 9. Deploy (production)
Production is `https://table-pattern-maker.vercel.app` (Vercel Hobby) on its own **prod** Supabase project (`imquxzbrorekzfbyrhli`). Vercel builds and deploys **production from `master` only**, through its Git integration. Preview deployments are off, so no build ever runs without the prod env vars. The dev project gets no Vercel URLs.

### One-time setup (done 2026-12-21)
1. **Supabase prod project** (Free, default region). Note its URL `https://<prod-ref>.supabase.co` and its **publishable** key. Never copy a secret or service-role key.
2. Prod **SQL Editor** → run all of `supabase/migrations/0001_patterns.sql`, then `supabase/tests/rls.sql`. Expect `PASS: all RLS and get_shared_pattern checks succeeded`.
3. Prod → **Authentication → Sign In / Providers**: **Google on**, with the same Client ID and secret as dev. **Email stays off** (production is Google-only; email test users exist on dev only).
4. **Google Cloud → the same OAuth client → Authorized redirect URIs**: add `https://<prod-ref>.supabase.co/auth/v1/callback` and keep the dev one. Anyone outside the test-user list can sign in only once the consent screen is **Published** (section 1).
5. **Vercel** → New Project → import the GitHub repo → production branch `master`. Next.js is detected automatically.
   - Before the first deploy, **Settings → Environment Variables** (Production only): `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the **prod** project. Add nothing else (no `E2E_*`, no secret keys).
   - **Settings → Build and Deployment → Node.js version**: the newest offered (26.x).
   - If the build log shows the wrong pnpm version or a lockfile error, add the env var `ENABLE_EXPERIMENTAL_COREPACK=1` (the repo pins pnpm in `packageManager`) and redeploy. It was not needed so far.
6. Deploy, then turn previews off: **Settings → Build and Deployment → Ignored Build Step → "Only build production"**.
7. Prod Supabase → **Authentication → URL Configuration**: Site URL `https://table-pattern-maker.vercel.app`, Redirect URLs `https://table-pattern-maker.vercel.app/**`. No localhost entry.
8. **Google Cloud → the same OAuth client → Authorized JavaScript origins**: add `https://table-pattern-maker.vercel.app`.
9. On the live URL: **Continue with Google** → `/patterns` → **Sign out** → `/`.

Never connect the Supabase MCP to the prod project.

### Changing an env var needs a Redeploy
`NEXT_PUBLIC_*` values are **inlined into the JavaScript at build time**. After you change one in Vercel, open **Deployments → the latest production deployment → ⋯ → Redeploy**. Saving the variable alone changes nothing on the live site.

### Shipping a change
Merge into `master` and push. Vercel builds and deploys production by itself. Watch it go green under **Deployments**.

### Production smoke test
Public checks only (no sign-in): landing page, the Google button goes to the **prod** Supabase project, signed-out redirect, `/v/<bad-token>` message + `noindex`, `/dev/editor` is 404, `GET /auth/signout` is 405, and `/api/keep-alive` answers `{ "ok": true }`. It runs in all three Playwright browser profiles.

PowerShell:
```powershell
$env:BASE_URL="https://table-pattern-maker.vercel.app"; pnpm exec playwright test e2e/prod-smoke.spec.ts; Remove-Item Env:BASE_URL
```
Bash: `BASE_URL=https://table-pattern-maker.vercel.app pnpm exec playwright test e2e/prod-smoke.spec.ts`

With `BASE_URL` set, Playwright runs **only** `prod-smoke.spec.ts` and starts no dev server, so the dev specs can never hit production. Without it, `pnpm e2e` works as before and the smoke spec skips. To try it against a local production build, run `pnpm build` and `pnpm start` in one terminal and use `BASE_URL=http://localhost:3000` (the "not the dev project" check is skipped on localhost).

### Keep-alive cron (Supabase Free pausing)
Supabase Free pauses a project after about a week without activity. `vercel.json` schedules a **Vercel Cron** job once a day (06:00 UTC; daily is the Hobby maximum, and Hobby may fire it any time within that hour) that calls `GET /api/keep-alive`. The route makes one `get_shared_pattern` call with a token no pattern has, so it touches no real data. It needs no secret. Vercel runs crons only on **production** deployments.
- **Check it:** Vercel → Project → **Settings → Cron Jobs** lists `/api/keep-alive` (daily). Click **Run**, then open its logs: the request should return 200. Opening `https://table-pattern-maker.vercel.app/api/keep-alive` in a browser shows `{"ok":true}`. `{"ok":false}` (503) means the database didn't answer.
- **If it paused anyway:** the Supabase dashboard shows a "paused" banner on the project and the live site can't load patterns. Open the prod project → **Resume project** and wait a few minutes. Nothing is lost. A pause despite the cron means Supabase doesn't count the ping as activity: write that down in the 009 task Notes.
