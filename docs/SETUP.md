# Setup

How to get Table Pattern Maker running against the **dev** Supabase project (`juitvdkutbszprujluuu`), and how to set up **production** later (task 009).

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

## Production (done in task 009)
- [ ] Create a new Supabase project for production (Free plan). Note its URL and **publishable** key.
- [ ] SQL Editor → run `supabase/migrations/0001_patterns.sql`. Optionally run `supabase/tests/rls.sql` (it rolls back).
- [ ] Google Cloud Console → the same OAuth client → add the prod callback as a second **Authorized redirect URI**: `https://<prod-ref>.supabase.co/auth/v1/callback`, and add the Vercel URL to **Authorized JavaScript origins**.
- [ ] Prod Supabase → Providers → **Google**: enable it with the same Client ID and secret.
- [ ] Prod Supabase → **Email provider stays OFF**.
- [ ] Prod Supabase → URL Configuration: Site URL = the Vercel production URL, Redirect URLs = `https://<vercel-url>/**`.
- [ ] Vercel → Project → Settings → Environment Variables (Production): `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the **prod** project. No other Supabase keys.
- [ ] Never connect the Supabase MCP to the prod project.
