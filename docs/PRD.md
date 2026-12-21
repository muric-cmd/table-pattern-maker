# Table Pattern Maker: PRD & Statement of Work

| | |
|---|---|
| Version | 1.4 (2026-12-21): production deploy, daily keep-alive cron at `/api/keep-alive`, debug fill removed (Q38) · 1.3 (2026-12-20): turning sharing off retires the link, off and regenerate both confirm, Share saves first (Q37) · 1.2 (2026-12-16): editor auto-retries saves, rename from the header, no Share stub (Q36) · 1.1 (2026-12-15): PDF + Excel export replace .txt + .docx (Q35) |
| Status | Approved for build |
| Owner | Project owner (creator of the 18th birthday event) |
| Delivery model | Spec-driven, **one AI agent per task** (see `docs/tasks/`) |
| Deadline | **Phase A: tonight (2026-12-13).** Phase B: after the event |

---

# Part 1: Product Requirements (PRD)

## 1. Overview
Table Pattern Maker is a mobile-first web app. A **creator** draws a simple schema of a venue, places tables, and seats guests at them. The creator saves the pattern to their account and shares a link. A **viewer** opens the link without an account, sees the layout, taps a table to see who sits there, and downloads a guest list (PDF or Excel). The list is generated **only from data the creator entered**.

**Why:** to organise the owner's 18th birthday seating.

**Design principle:** the app must be usable by someone who has only ever used Paint and a web browser. That means fewer buttons, big touch targets, plain words, no jargon, and no hidden gestures without a visible button alternative.

## 2. Users & roles
| Role | Account | Can do |
|---|---|---|
| Creator | Required (Google sign-in) | Create, rename and delete patterns. Edit layout, tables and guests. Share, unshare and regenerate the link. Toggle note visibility. Export with notes. |
| Viewer | None | Open a shared link, pan and zoom the layout, tap a table to see its guests (plus notes if the creator allows), and download PDF/Excel (notes only if allowed). |

## 3. Scope

### 3.1 In scope: Phase A (ship tonight)
Google auth · pattern dashboard · canvas editor (room, round/rect tables, walls, areas with NO SPACE) · placement rules · zoom/pan · table numbering and names · guests with notes · autosave · share link (on/off/copy/regenerate) · notes visibility toggle · public viewer · PDF and Excel export · English UI with centralised strings · Vitest unit tests and Playwright E2E per task · deploy to Vercel.

### 3.2 In scope: Phase B (after tonight)
Undo/redo · Serbian (Cyrillic) UI with a language toggle · full E2E suite in CI.

### 3.3 Out of scope (do NOT build)
Realtime or multi-user collaboration · seat capacity/limits · seat dots · real-world units (meters) · free-angle rotation · diagonal walls · freehand/polygon rooms · plus-ones, RSVP, invitations or emails to guests · guest master list / drag-to-assign · preset icons (stage, bar…) · an image or PDF of the layout/venue drawing (the **guest-list** PDF of FR-19 is in scope; it contains no drawing) · templates · payments · admin panel · analytics · offline mode · any login method other than Google · languages other than English and Serbian Cyrillic.

## 4. Functional requirements
Each FR has acceptance criteria (AC). Phase in brackets.

### Auth & account
- **FR-01 Google sign-in/out** [A]. The landing page `/` shows one large "Continue with Google" button. After sign-in the user lands on `/patterns`. A sign-out action exists in the dashboard header.
  - AC: a new Google user can sign in and sees an empty dashboard. Sign-out returns them to `/`.
- **FR-02 Route protection** [A]. `/patterns` and `/patterns/*` require a session. `/v/*` and `/` are public.
  - AC: visiting `/patterns` signed out redirects to `/`. Visiting `/` signed in redirects to `/patterns`.

### Dashboard
- **FR-03 List patterns** [A]. Shows the creator's own patterns (title, last edited), newest first. The empty state says "No venues yet" and shows a New button.
  - AC: user A never sees user B's patterns (enforced by RLS, not only the UI).
- **FR-04 Create pattern** [A]. "New pattern" creates a pattern titled "My venue" with an empty 1000×600 room and opens the editor.
- **FR-05 Rename / delete pattern** [A]. Rename uses a dialog (1–80 chars). Rename is also available from the editor header. Delete uses a confirm dialog and is permanent.

### Editor: canvas & objects
- **FR-06 Room** [A]. A single rectangle room with a visible corner handle for resizing (min 300×200, max 4000×4000). The room can't shrink past any object inside it.
- **FR-07 Tables** [A]. Buttons "Round table" and "Rect table" add a table (round Ø80, rect 120×60) at a free spot near the centre of the view.
- **FR-08 Wall** [A]. The "Wall" button adds a thick wall (200×16), horizontal or vertical only. It can be resized along its length only (min 40). Rotate 90° toggles horizontal and vertical.
- **FR-09 Area** [A]. The "Area" button adds a labeled rectangle (160×100, label "Area"). The user can edit the label and check **NO SPACE**. When checked, the area shows diagonal hatching, keeps its label, and nothing can be placed on it.
- **FR-10 Manipulate objects** [A]. Tap to select. Drag to move. Handles to resize (round tables keep a circle shape). A "Rotate 90°" button. A "Delete" button with a confirmation dialog (until FR-23 ships).
- **FR-11 Placement rules** [A]. Objects always stay fully inside the room. No object may overlap another, except that walls may overlap walls. Touching edges is allowed. An illegal drop or resize visibly snaps back and shows a short toast ("No room there"). If an added object has no free spot, the toast "No free space" appears and nothing is added.
- **FR-12 Zoom & pan** [A]. Pinch to zoom (0.25×–4×), drag empty space to pan, and on-screen +/−/Fit buttons. "Fit" shows the whole room. In portrait, a dismissible hint suggests rotating the phone.

### Tables & guests
- **FR-13 Table numbering & name** [A]. New tables get the next number (max existing + 1, starting at 1). The number is editable but must be unique (inline error, not saved). Tables have an optional name (≤40 chars). The canvas shows the number (large), the name (small) and the guest count.
- **FR-14 Guests** [A]. Tapping a table opens a bottom sheet with a guest name input and Add button (Enter also adds, and focus stays for fast typing). Each guest has a name (1–80) and an optional note (≤200) and can be edited or removed. There is no capacity limit (max 50 guests per table as an abuse guard).

### Persistence
- **FR-15 Autosave** [A]. Every change saves automatically 1 s after the last edit. The header shows "Saving…", "Saved" or "Not saved – Retry". A failed save is retried quietly after 2 s, 5 s and 10 s, and again when the connection comes back; a save with no answer after 15 s counts as failed. Only then does the header show "Not saved – Retry" with one message. If the creator was signed out, the message says so ("Sign in again in a new tab, then tap Retry") and the edits stay on screen. Back saves any pending change first, then opens the dashboard. The browser warns before leaving while a save is pending or failed.

### Sharing & viewing
- **FR-16 Share link** [A]. The Share dialog has a "Link sharing" switch (default off), a Copy link button (with the native share sheet on mobile where available), and "Generate new link" (with a confirmation that the old link stops working). Links use an unguessable token of 144 bits: `/v/<token>`. The link always shows the latest saved version.
  - Turning the link off asks for confirmation and also **retires** it: the old link never works again, and turning sharing on later gives a **new** link (Q37).
  - Tapping Share first saves any pending edit, then opens the dialog. If that save fails, the dialog says the latest changes aren't saved yet.
  - AC: with sharing off, or with an old token, the viewer sees "This link is off or doesn't exist."
- **FR-17 Notes visibility** [A]. Per-pattern switch "Show notes to viewers" (default off). When off, notes are **removed in the database function** before data is sent, so they never reach a viewer's browser.
- **FR-18 Public viewer** [A]. `/v/<token>` works without an account and shows the title and a read-only canvas with zoom/pan/Fit. Tapping a table opens a sheet listing its guests (with notes if allowed). The page is not indexed by search engines.

### Export
- **FR-19 PDF export** [A]. Download `<title>-guest-list.pdf` (A4 portrait) with the §7 content: the pattern title as a bold heading, bold table headers, guests as bullets, "Guests: N", a bold final total, and a "Page X of Y" footer.
- **FR-20 Excel export** [A]. Download `<title>-guest-list.xlsx` with one sheet "Guest list": the bold title in A1, row 2 empty, then the §7 lines one per row in column A (table headers and the total bold). Every cell is text, never a formula.
- **FR-21 Export permissions** [A]. Both the creator and viewers can export. The creator's export always includes notes. A viewer's export includes notes only if FR-17 is on.

### UI language
- **FR-22 Centralised strings** [A]. Every UI string comes from `lib/i18n/en.ts` through `t(key)`. There are no hard-coded user-facing strings in components.
- **FR-23 Undo / redo** [B]. Undo and Redo buttons (and Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z) for all editor changes, with a history of 100 steps.
- **FR-24 Serbian Cyrillic** [B]. EN / СР toggle stored in a cookie, with `<html lang>` updated. Export labels follow the selected language.

## 5. Non-functional requirements
- **NFR-01 Mobile-first:** designed for 360–430 px wide phones first. Landscape is supported and recommended in the editor. Desktop works.
- **NFR-02 Simplicity:** touch targets ≥ 44×44 px. Buttons show an icon **and** a text label. Every gesture has a button alternative. Wording is plain ("Add guest", not "Create entity").
- **NFR-03 Free tooling only:** Supabase Free, Vercel Hobby, Google Cloud OAuth (free), and open-source npm packages.
- **NFR-04 Security & privacy:** RLS on every table. There is no anon access to tables, and viewers only use the `get_shared_pattern` RPC. No service-role key in the app. Notes are stripped server-side. Viewer pages use `noindex`.
- **NFR-05 Performance:** the editor stays smooth (no visible lag) with 100 objects on a mid-range phone. Konva, pdfmake and write-excel-file are loaded client-side/lazily and never block the landing page.
- **NFR-06 Robustness:** every saved document is validated with zod on the server. Limits: 300 objects, 50 guests per table, and a document under 500 KB (DB check).
- **NFR-07 Accessibility (basic):** buttons have labels, there is focus management in sheets and dialogs, and colour is never the only signal (NO SPACE uses hatching plus a label).

## 6. Data model
All objects are **axis-aligned rectangles** (x, y = top-left, unitless world coordinates). A 90° rotation swaps width and height around the centre, so there is no rotation field.
```ts
type Guest = { id: string; name: string /*1–80*/; note?: string /*≤200*/ };
type Base  = { id: string; x: number; y: number; w: number; h: number };
type RoundTable = Base & { kind: 'round'; number: number; name?: string; guests: Guest[] }; // w === h
type RectTable  = Base & { kind: 'rect';  number: number; name?: string; guests: Guest[] };
type Wall       = Base & { kind: 'wall' };   // short side fixed at 16
type Area       = Base & { kind: 'area'; label: string; noSpace: boolean };
type PatternDoc = { version: 1; room: { w: number; h: number };
                    objects: (RoundTable | RectTable | Wall | Area)[] };
```
Defaults: round Ø80 · rect 120×60 · wall 200×16 · area 160×100. Minimums: table 40 · wall length 40 · area 40×40. Room: min 300×200, max 4000×4000.

**Table `public.patterns`**
| column | type / default |
|---|---|
| id | uuid pk, `gen_random_uuid()` |
| owner_id | uuid not null, default `auth.uid()`, FK `auth.users` on delete cascade |
| title | text not null default `'My venue'`, check length 1–80 |
| doc | jsonb not null (empty room by default), check `pg_column_size(doc) < 512000` |
| share_token | text unique not null, default `translate(encode(extensions.gen_random_bytes(18),'base64'),'+/','-_')`. The app replaces it (same format: 18 CSPRNG bytes, base64url, 24 chars) when sharing is turned off and on "Generate new link" |
| share_enabled | boolean not null default false |
| show_notes | boolean not null default false |
| created_at / updated_at | timestamptz, `updated_at` set by trigger |

- RLS: select/insert/update/delete only where `owner_id = auth.uid()`. There is no policy for `anon`.
- `public.get_shared_pattern(p_token text) returns jsonb` is `security definer`, `set search_path = ''`, and returns `{ title, doc, show_notes }` only when `share_enabled`, otherwise `null`. When `show_notes = false`, every `guests[*].note` key is removed. Execute is granted to `anon, authenticated`.

## 7. Export format (exact)
```
Table no. 1 (Family):
- Ana (vegetarian)
- Marko

Guests: 2

Table no. 2:
- Jovan

Guests: 1

Total guests: 3
```
Rules:
- Tables are sorted by number ascending, and guests appear in entry order.
- `(name)` appears only if the table has a name. `(note)` appears only if the guest has a note **and** notes are included.
- Tables with 0 guests are listed with `Guests: 0`. With no tables at all, the file contains only `Total guests: 0`.
- Lines end with `\n` and the file ends with a single trailing newline.
- The file name is the slugified title plus `-guest-list.pdf` or `-guest-list.xlsx`.

**Rendering.** The §7 text above is the canonical content (the line-ending rules describe that text; the files carry it as follows). Both files start with the pattern title as a bold line. PDF: table headers and the total are bold, guests are a real bulleted list (shown without the leading `- `), and blank lines become spacing. Excel: A1 is the title, row 2 is empty, then each §7 line is one row in column A (blank lines are empty rows), and table headers and the total are bold.

## 8. Routes
| Route | Access | Purpose |
|---|---|---|
| `/` | public | Landing + Google sign-in |
| `/auth/callback` | public | OAuth code exchange (route handler) |
| `/auth/signout` | signed-in | POST, clears session |
| `/patterns` | signed-in | Dashboard |
| `/patterns/[id]` | owner | Editor |
| `/v/[token]` | public | Viewer |
| `/api/keep-alive` | public | Daily Vercel Cron ping that keeps Supabase Free from pausing |
| `proxy.ts` | — | Session refresh + guard (Next 16 replaces `middleware` with `proxy`) |

## 9. Tech stack (all free)
Next.js 16.5.1 (App Router) · React 19.3 · TypeScript · Tailwind CSS 4 · shadcn/ui (Button, Drawer, Dialog, AlertDialog, Input, Textarea, Switch, Checkbox, Sonner) · Supabase (Auth with Google, Postgres, RLS) with `@supabase/supabase-js` and `@supabase/ssr` · `konva` + `react-konva` · `zod` · `pdfmake` · `write-excel-file` · Vitest + Testing Library + jsdom · Playwright · Vercel Hobby.

## 10. Facts, assumptions, recommendations

**Facts (given by the owner)**
The owner is a JS/React developer. The stack is Next.js + Supabase + shadcn. The app is mobile-first, and horizontal view is acceptable. The UI must be extremely simple. Exports use only creator data. The deadline is tonight. All decisions are in §11.

**Assumptions (confirm or override)**
- A1: Walls may overlap or touch other walls (corners). All other pairs may touch but not overlap.
- A2: Empty tables appear in exports with `Guests: 0`. Tables are sorted by number.
- A3: One device edits at a time. Autosave is last-write-wins.
- A4: New pattern defaults: room 1000×600, sharing off, notes hidden.
- A5: In Phase B, export labels follow the UI language.
- A6: Portrait works, with a hint to rotate the phone in the editor.
- A7: Abuse limits are 300 objects and 50 guests per table.
- A8: E2E tests sign in through a **separate free Supabase "dev" project** where the Email provider is enabled for a test user. Production has Google only.

**Recommendations**
- Build pure logic (001) first and keep all rules inside it, so the UI can't drift.
- Test touch on a real phone as soon as 004 lands.
- Cut order if time runs out tonight: notes polish → Excel → regenerate link → pinch zoom (keep the +/− buttons). The viewer and PDF export must ship.

## 11. Decision log
| # | Decision |
|---|---|
| Q1 | Public signup |
| Q2/Q5 | Google sign-in only (Supabase built-in provider + free Google OAuth client) |
| Q3 | Many patterns per account, with a dashboard (create/rename/delete) |
| Q4/Q31 | English + Serbian Cyrillic toggle; Serbian deferred to Phase B |
| Q6 | Rectangle room + buttons: round table, rect table, wall, area |
| Q7/Q9/Q13 | Labeled rectangles ("Area") with a NO SPACE option: hatched, keeps its label, blocks placement |
| Q8 | Round + rectangular tables |
| Q10 | Wall: very thick, horizontal/vertical only |
| Q11 | 90° rotate button |
| Q12 | No units |
| Q14 | Inside room + no overlaps |
| Q15/Q16 | Pinch zoom + pan + buttons; react-konva |
| Q17 | Auto number (editable) + optional name |
| Q18 | No capacity |
| Q19 | Tap table → type names |
| Q20 | Guest = name + note |
| Q21/Q22 | Export everything; per-table count + grand total |
| Q23 | Creator and viewers can download |
| Q24/Q25 | Per-pattern notes toggle; viewer export follows it |
| Q26 | Unguessable live link, can be turned off and regenerated |
| Q27 | Autosave + indicator |
| Q28 | Undo/redo (Phase B) |
| Q29 | Vercel Hobby |
| Q30 | Vitest + Playwright |
| Q32/Q33/Q34 | Deadline tonight → two phases; i18n and undo/redo deferred |
| Q35 | PDF + Excel replace .txt/.docx (2026-12-15) |
| Q36 | Editor: auto-retry saves, rename from header, no Share stub (2026-12-16) |
| Q37 | Sharing: off retires the link, both off and regenerate confirm, token made in the Server Action, no 0002 migration (2026-12-20) |
| Q38 | Deploy: separate prod Supabase project, auto-deploy master with previews off, daily keep-alive cron, debug fill removed (2026-12-21) |

## 12. Risks & trade-offs
| Risk | Impact | Mitigation |
|---|---|---|
| Deadline tonight | High | Parallel agents (see the task graph); cut order in §10 |
| Google OAuth misconfiguration (redirect URLs) | High | `docs/SETUP.md` checklist; do it first, in parallel with 000 |
| Konva pinch vs drag conflicts on touch | Medium | Real-phone check right after 004; +/− buttons as a fallback |
| "Why won't it move?" (no-overlap rule) | Medium | Visible snap-back + toast |
| Autosave last-write-wins | Low | Single-device assumption A3 |
| The link exposes guest names to anyone holding it | Medium | Sharing off by default, off switch, regenerate, noindex |
| Supabase Free pauses after ~1 week idle | Low | Daily keep-alive cron (Q38); resume by hand if it still pauses |
| Google-only login blocks automated E2E | Medium | Assumption A8: separate dev project with an email test user |

---

# Part 2: Statement of Work (SoW)

## 13. Deliverables
1. Source code in this repo implementing FR-01…FR-22 (Phase A) and FR-23…FR-24 (Phase B).
2. `supabase/migrations/0001_patterns.sql` (schema, RLS, RPC).
3. `docs/SETUP.md`: Supabase + Google OAuth + Vercel setup checklist.
4. Automated tests: Vitest unit tests (domain logic, export) and Playwright E2E (mobile + desktop).
5. A production deployment on Vercel with a working share link.

## 14. Phases & milestones
| Milestone | Contents | Target |
|---|---|---|
| M0: Setup | 000 + manual Supabase/Google setup | Tonight, first |
| M1: Core | 001, 002, 004 (parallel) | Tonight |
| M2: Features | 003, 005, 008 (parallel) → 006 → 007 | Tonight |
| M3: Launch | 009 deploy + real-phone smoke test | Tonight |
| M4: Polish | 101, 102, 103 | After the event |

## 15. Task index
Run order: **[000] → [001 ∥ 002 ∥ 004] → [003 ∥ 005 ∥ 008] → [006] → [007] → [009]**, then **[101 ∥ 102] → [103]**.

| ID | Title | Depends on | Group | Phase | FRs |
|---|---|---|---|---|---|
| 000 | Foundations | — | 1 | A | FR-22 |
| 001 | Domain logic (pure TS) | 000 | 2 | A | FR-06, FR-08, FR-09, FR-11, FR-13, FR-14, FR-19 |
| 002 | Supabase + Google auth | 000 | 2 | A | FR-01, FR-02, FR-17 |
| 004 | Canvas editor component | 000 (uses 001) | 2 | A | FR-06…FR-12 |
| 003 | Dashboard | 002 | 3 | A | FR-03, FR-04, FR-05 |
| 005 | Table & guests sheet | 001, 004 | 3 | A | FR-13, FR-14 |
| 008 | Export PDF + Excel | 001 | 3 | A | FR-19, FR-20, FR-21 |
| 006 | Editor page + autosave | 003, 004, 005, 008 | 4 | A | FR-15 |
| 007 | Sharing + public viewer | 002, 006, 008 | 5 | A | FR-16, FR-17, FR-18, FR-21 |
| 009 | Deploy + production smoke | all A | 6 | A | all A |
| 101 | Undo / redo | 009 | 7 | B | FR-23 |
| 102 | Serbian Cyrillic i18n | 009 | 7 | B | FR-24 |
| 103 | Full E2E suite + CI | 101, 102 | 8 | B | all |

Task specs: `docs/tasks/<ID>-<slug>.TODO.md` (status in the extension: `.TODO` → `.REWORK` / `.QA` → `.DONE`). Workflow: `docs/tasks/README.md`. Prompts: `docs/PROMPTS.md` (Plan → Implement → Review).

## 16. Definition of Done (every task)
- [ ] Only the task's scope is implemented. Nothing from "Out of scope" is added.
- [ ] Tests were written from the acceptance criteria **before** the implementation, and they pass.
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build` all pass.
- [ ] The task's Playwright spec passes (`pnpm exec playwright test <spec>`), where listed.
- [ ] No hard-coded UI strings (FR-22). No secrets committed. `.env.local` stays git-ignored.
- [ ] Any deviations or new assumptions are written into a "Notes" section at the bottom of the task file.
- [ ] The Review prompt (`docs/PROMPTS.md`) gives no FAIL, so the file is renamed to `.QA.md`. After the owner's Manual QA passes, it is renamed to `.DONE.md`.

## 17. Acceptance & sign-off (owner checks on a real phone, production URL)
- [ ] Sign in with Google → New pattern → resize the room.
- [ ] Add 2 round tables, 1 rect table, 1 wall, and 1 area "Band" with NO SPACE checked (hatched).
- [ ] Dragging a table onto "Band" snaps it back with a toast. Rotating the rect table works.
- [ ] Add guests with one note, rename a table, change a number (a duplicate is refused).
- [ ] Reload → everything persisted. The indicator shows "Saved".
- [ ] Share on, notes off → open the link in a private window on another phone → tap a table → names without notes.
- [ ] Download the PDF and Excel files as the viewer → they match §7 with no notes. The creator export includes notes.
- [ ] Sharing off → the link shows "This link is off or doesn't exist". Turn it on again → a new link. Regenerate → the old link is dead.
