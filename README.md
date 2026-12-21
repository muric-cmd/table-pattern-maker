# Table Pattern Maker

A mobile-first web app for event seating. A creator signs in with Google, draws the venue (room, walls, areas), places round and rectangular tables, types in the guests, and shares a view-only link. Viewers need no account: they tap a table to see who sits there and download the guest list as PDF or Excel.

**Live:** https://table-pattern-maker.vercel.app

## Commands (pnpm only)
```sh
pnpm install     # install dependencies
pnpm dev         # dev server on http://localhost:3000 (pnpm dev -H 0.0.0.0 to test on a phone over LAN)
pnpm test        # unit tests (Vitest)
pnpm e2e         # end-to-end tests (Playwright, starts pnpm dev)
pnpm lint
pnpm typecheck
pnpm build
```

Production smoke test against the live site (PowerShell):
```powershell
$env:BASE_URL="https://table-pattern-maker.vercel.app"; pnpm exec playwright test e2e/prod-smoke.spec.ts; Remove-Item Env:BASE_URL
```

## Docs
- [`docs/PRD.md`](docs/PRD.md): what the app does (source of truth)
- [`docs/SETUP.md`](docs/SETUP.md): local setup, Supabase, Google sign-in and the production deploy
- [`docs/tasks/README.md`](docs/tasks/README.md): how the work is split into tasks
