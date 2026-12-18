# LifeOS

A personal operating system built with Next.js (App Router), React, and TypeScript, backed
by Firebase Firestore.

## Feature 1 — Home Dashboard & Shortcuts (Most Visited Sites)

`/` is a home dashboard backed by Firestore data:

- **Top shortcuts** — up to five shortcuts ordered by recorded visit count (then most
  recent visit, then title), each showing its visit total and opening in a new tab.
- **Today's tasks** — tasks due on the current date, open ones first, with done styling.
- **This week** — the current Sunday-first 7-day calendar with today highlighted and up
  to three task entries per day (plus a `+N more` hint).
- Header stats summarize total visits, open tasks due today, and calendar entries this week.

`/shortcuts` manages the shortcut list: add a site with a **title**, **URL**, and optional
**note** (a missing `https://` is filled in automatically; only `http`/`https` URLs are
accepted), search by title, URL, or note, open a shortcut, or remove one. Every shortcut
open records a visit through `POST /api/sites/:id/visit`, which increments `visits` and
updates `lastVisitedAt` inside a Firestore transaction without touching `updatedAt`.

## Feature 2 — People & Role-Fit Evaluation

`/people` lists the people in your life. Add each with a **name** and **role**, then
evaluate them against the
**Teammate Reliability & Role-Fit Rubric** (10 metrics, scored 1–5):

- **Reliability** = average of metrics 1, 2, 3, 5, 8 (Follow-Through, Early Warning, Output
  Care, Carry vs. Drag, Credit & Blame)
- **Independence & Skill** = average of metrics 4, 6 (Self-Direction, Role Fit / Skill)
- Each average splits at **3.5** into High / Lower, mapping to one of four suggested roles:

| Profile | Suggested role | Best tasks & boundaries |
| --- | --- | --- |
| High reliability + high independence | Core / Co-Owner | Ambiguous, high-stakes parts where failure affects the whole output |
| High reliability + lower independence | Executor | Clearly defined, checklist-style deliverables with examples |
| Lower reliability + high independence | Specialist / Consultant | Isolated, high-impact tasks with an early internal deadline; keep off the critical path |
| Lower reliability + lower independence | Contained Support | Low-risk, easily replaceable tasks so the project still ships if dropped |

The rubric's two guardrails are surfaced in the UI:

- **Metric 10 (Current Bandwidth)** is not part of either composite. When it is 2 or lower,
  the assessment panel shows a bandwidth guardrail before heavy roles are assigned.
- An **overall average** is shown for reference only — role fit is driven by the two
  composites, not a single sum.

## Feature 3 — Tasks Inbox

A lightweight inbox for capturing tasks before sorting them. Every task requires:

- **Title** — what needs doing (up to 160 characters)
- **Tags** — one or more comma-separated tags (normalized to lowercase, up to 8 tags of 24
  characters)
- **Time needed** — whole minutes from 1 to 1440
- **Energy needed** — `low`, `medium`, or `high`
- **Due date** — a real calendar date in `YYYY-MM-DD` form

Tasks are sorted by soonest due date (then oldest created first), can be searched by title
or tag, and removed once handled.

Tasks also carry a **status**: `open` or `done`. Each task card has a checkbox to mark it
done or reopen it; done tasks are styled with a struck-through title and a Done chip, and
the `completedAt` timestamp is set on open → done and cleared on done → open. Status filter
tabs (**All / Open / Done**) show counts and combine with the search box. Tasks created
before status existed are treated as `open`.

## Feature 4 — Settings (Reorder / Hide Features)

`/settings` lists every feature (`home` → displayed as **Home**, `people`, `tasks`,
`notes` → displayed as **Sticky notes**, and `calendar`) with a **Visible / Archived** status,
**Archive** / **Restore** buttons, and drag handles to set the sidebar order.

- Drag a feature by its dotted handle and drop it on another row to reorder; touch drags
  use a pointer fallback and keyboard users can move the focused handle with Arrow Up /
  Arrow Down. The saved `featureOrder` drives the sidebar, and Settings always stays last.
  Archived features keep their slot in the order.
- Archiving a feature removes its sidebar link and adds an "archived" banner on its pages
  with a link back to Settings.
- Archiving never deletes data: archived routes stay reachable by URL, and restoring the
  feature brings the sidebar link back.
- Settings itself is always visible in the sidebar and cannot be archived.
- Changes save immediately via `PUT /api/settings` and refresh the shell so the sidebar
  updates right away.

## Feature 5 — Calendar

`/calendar` is a month view that places your tasks on their due dates.

- Fixed 6-week Sunday-first grid with previous/next month navigation and a **Today**
  button; today and the selected day are highlighted.
- Each day cell shows up to three entries (tinted by energy level, struck through when
  done) with a "+N more" hint; clicking a day opens an agenda panel with the full list:
  title, source badge, Done chip for completed tasks, tags, time needed, energy needed,
  and a link back to Tasks.
- Calendar entries come from a source-agnostic `CalendarEntry` shape
  (`src/lib/domain/calendar.ts`), so future features can contribute entries without
  changing the grid or day panel.
- Calendar reads tasks through the existing service on the server; no new Firestore
  collection or API route is needed. Calendar can be archived from Settings like any other
  feature.

## Feature 6 — Sticky Notes

`/notes` is a color-coded sticky-note board backed by the `notes` collection. Each note has:

- **Note text** — required, up to 2000 characters, trimmed on save
- **Tags** — required and normalized with the exact same tag rules as tasks: comma-separated
  or list input, lowercase, trimmed, leading `#` stripped, single spaces, de-duplicated,
  between 1 and 8 tags, each up to 24 characters

Notes are sorted newest-created first (with body/id tie-breakers), can be searched by note
text or tag, edited inline (body and tags), and removed. The header summary shows the note
count and distinct tag count, and each note gets a deterministic pastel tone and update date.
Sticky notes can be archived from Settings and restored like every other feature.

### Using the app

```bash
npm install
npm run dev
```

Open http://localhost:3000.

- `/` — Home dashboard: top-used shortcuts, tasks due today, and this week's calendar.
- `/shortcuts` — Shortcuts manager: list sorted by visits; add, search, open, and remove links.
- `/people` — roster: add a person (name + role), search/filter, see evaluation summaries.
- `/people/[id]` — edit or remove a person, score the 10 metrics (1–5), record best skill
  and notes, and watch the live preview of the suggested role. Once all 10 metrics are
  scored, every change saves automatically after a short pause (no Save button); the
  evaluation can still be cleared.
- `/tasks` — task inbox: capture a task with title, tags, time needed, energy needed, and
  due date; mark tasks done/open, filter by status, search, and remove tasks.
- `/notes` — sticky notes board: add, search, edit inline, and remove notes with the same
  tag rules as tasks; notes are sorted newest first.
- `/calendar` — month calendar showing tasks on their due dates, with a selected-day
  agenda.
- `/settings` — workspace settings: reorder features in the sidebar, and archive or
  restore Home, People, Tasks, Sticky notes, and Calendar.

The sidebar footer shows the current git branch above the git commit short hash (both
resolved server-side in the root layout).

Route navigation is tuned for instant feedback: every route has a `loading.tsx` skeleton,
sidebar links prefetch their destination, visited routes stay cached client-side for a
short window (`experimental.staleTimes`), and a short opacity fade plays on each route change.

Visual identity: violet index cards on a lavender desk. Deep-violet catalog-drawer sidebar
with a marigold active tab, Bricolage Grotesque for display type, Instrument Sans for body,
and hard ink borders with offset shadows on cards, buttons, and fields. Design tokens live at
the top of `src/app/globals.css`; the visual-identity overrides sit in one block at the end.

Responsive behavior follows the `responsive-ui` skill: fluid `clamp()` type and spacing,
standard 640 / 768 / 1024 / 1280 / 1440 breakpoints, a wrapping top nav on phones, a sticky
single-row nav on tablets, compact calendar cells below 480px, 44px touch targets on coarse
pointers, and 16px form inputs to prevent mobile zoom.

### Project skills

`.opencode/skills/` contains the project skills used to build and review LifeOS:

- `vercel/` — combined Vercel skill covering the Web Interface Guidelines, React/Next.js
  best practices, and React composition patterns. The bundled references live in
  `.opencode/skills/vercel/references/`: `web-interface-guidelines.md` (pinned Vercel
  snapshot, commit `434b7f91364665f2f733b310ec54809bf8f37937`), `react-best-practices.md`,
  and `composition-patterns.md`.
- `frontend-design/` and `responsive-ui/` — visual direction and responsive layout rules.

The UI applies that guidance with a skip-to-content link and focusable `<main>` landmark,
native `<button>` drag handles in Settings, React 19 `use()` context reads, accessible
confirmation dialogs for destructive removals, and touch/typography CSS safeguards
(`touch-action: manipulation`, balanced headings, tabular numerals, modal scroll
containment).

### API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/people` | List people (sorted by name) |
| `POST` | `/api/people` | Create a person `{ name, role }` |
| `GET` | `/api/people/:id` | Fetch one person |
| `PATCH` | `/api/people/:id` | Update `{ name, role }` |
| `DELETE` | `/api/people/:id` | Remove a person and their evaluation |
| `PUT` | `/api/people/:id/evaluation` | Save `{ scores, bestSkill?, notes? }` |
| `DELETE` | `/api/people/:id/evaluation` | Clear the evaluation |
| `GET` | `/api/sites` | List sites (sorted by title) |
| `POST` | `/api/sites` | Create a site `{ title, url, description? }` |
| `GET` | `/api/sites/:id` | Fetch one site |
| `PATCH` | `/api/sites/:id` | Update a site |
| `DELETE` | `/api/sites/:id` | Remove a site |
| `POST` | `/api/sites/:id/visit` | Record a shortcut visit (`visits + 1`, updates `lastVisitedAt`) |
| `GET` | `/api/tasks` | List tasks (sorted by due date) |
| `POST` | `/api/tasks` | Create a task `{ title, tags, timeMinutes, energy, dueDate, status? }` |
| `GET` | `/api/tasks/:id` | Fetch one task |
| `PATCH` | `/api/tasks/:id` | Update a task (including `status`) |
| `DELETE` | `/api/tasks/:id` | Remove a task |
| `GET` | `/api/notes` | List sticky notes (newest first) |
| `POST` | `/api/notes` | Create a sticky note `{ body, tags }` |
| `GET` | `/api/notes/:id` | Fetch one sticky note |
| `PATCH` | `/api/notes/:id` | Update a sticky note `{ body, tags }` |
| `DELETE` | `/api/notes/:id` | Remove a sticky note |
| `GET` | `/api/settings` | Fetch workspace settings (defaults to none hidden) |
| `PUT` | `/api/settings` | Save `{ hiddenFeatures: ("home" \| "people" \| "tasks" \| "notes" \| "calendar")[], featureOrder?: ("home" \| "people" \| "tasks" \| "notes" \| "calendar")[] }` |
| `POST` | `/api/auth/login` | Exchange `{ password }` for the `lifeos_session` cookie |
| `POST` | `/api/auth/logout` | Clear the `lifeos_session` cookie |

Every `/api/*` route except `/api/auth/login` and `/api/auth/logout` requires the
authenticated session cookie and returns `401` otherwise. Validation failures return `400`
with `{ error: { code, message, fields } }`; unknown ids return `404` with
`{ error: { code: "NOT_FOUND", message } }`.

## Deploying to Vercel (single-user access)

LifeOS is gated by a single workspace password. In production every page and every
`/api/*` route requires a valid HMAC-signed `lifeos_session` cookie; unauthenticated page
requests redirect to `/login`, and API requests return `401` with a JSON error. The proxy
in `src/proxy.ts` is the first gate, and each API handler is also wrapped with
`withApiAuth`, so the check still runs inside the route runtime. Failed logins are throttled
per client IP (5 attempts per 15 minutes per warm instance).

Production fails closed: if `LIFEOS_PASSWORD` or `LIFEOS_SESSION_SECRET` is missing, every
page redirects to `/login` (which shows a setup message) and API routes return `503`
`AUTH_NOT_CONFIGURED`. Local `next dev` stays open only when neither variable is set.

### 1. Lock Firestore rules and create a service account

The app reads and writes Firestore through the Firebase Admin SDK in production, so the
browser never talks to Firestore directly. Publish the locked rules in `firestore.rules`
that deny all client reads/writes:

```bash
npx firebase-tools deploy --only firestore:rules --project los4-99971
```

In Firebase Console -> Project settings -> Service accounts -> Generate new private key,
store the JSON as `FIREBASE_SERVICE_ACCOUNT_JSON` (or split its `project_id`,
`client_email`, and `private_key` across the three `FIREBASE_*` variables). Never commit
the key. Without Admin credentials, production fails closed and data pages return `500`.

### 2. Set Vercel environment variables

Import the repository in Vercel (Framework Preset: Next.js; no `vercel.json` needed) and add
these variables for Production and Preview:

| Variable | Value |
| --- | --- |
| `LIFEOS_PASSWORD` | A long, unique workspace password |
| `LIFEOS_SESSION_SECRET` | At least 32 random characters, e.g. `openssl rand -base64 32` |
| `LIFEOS_SESSION_TTL_SECONDS` | Optional; defaults to `2592000` (30 days) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Full service account JSON (or use the three `FIREBASE_*` fields) |

`NEXT_PUBLIC_FIREBASE_*` variables are only a local-development fallback and are not used
when `NODE_ENV=production`. Rotating `LIFEOS_PASSWORD` or `LIFEOS_SESSION_SECRET`
immediately invalidates existing sessions. For an extra layer, enable Vercel Deployment
Protection (Vercel Authentication) for preview and production URLs.

### 3. Deploy and use

Deploy with `vercel --prod` or from the Vercel dashboard. Open the deployment URL, enter the
workspace password on `/login`, and use the app normally. **Sign out** in the sidebar footer
clears the cookie. For local work, copy `.env.example` to `.env.local`, fill in the same
values, and run `npm run dev`; `.env.local` is gitignored.

## Firebase / Firestore

The app is connected to Firebase project **`los4-99971`**. Production server code uses the
Firebase Admin SDK (`src/lib/firebase/admin.ts` + `src/lib/firebase/firestore.ts`) with
service account credentials from the environment. The legacy web SDK config in
`src/lib/firebase/config.ts` is only a non-production fallback when Admin credentials are
absent (so local development keeps working); it is never used when `NODE_ENV=production`.

### Data model

Collection: **`people`** — one document per person, document id = person id (UUID).

```json
{
  "name": "Maya Okafor",
  "role": "Designer",
  "createdAt": "2026-01-10T09:00:00.000Z",
  "updatedAt": "2026-01-10T09:00:00.000Z",
  "evaluation": {
    "scores": {
      "followThrough": 5, "earlyWarning": 4, "outputCare": 5, "selfDirection": 4,
      "carryVsDrag": 4, "roleFitSkill": 5, "coachability": 4, "creditBlame": 5,
      "costFairness": 4, "currentBandwidth": 3
    },
    "bestSkill": "Visual design",
    "notes": "Ships clean files.",
    "updatedAt": "2026-01-12T09:00:00.000Z"
  }
}
```

`evaluation` is `null` until the person is scored. Updates and deletes run inside Firestore
transactions. Server route handlers use the Firestore repository directly; malformed
documents fail loudly (`StoreError` → `500`) instead of rendering broken scores.

Collection: **`tasks`** — one document per task, document id = task id (UUID).

```json
{
  "title": "Call the bank",
  "tags": ["admin", "phone"],
  "timeMinutes": 30,
  "energy": "medium",
  "dueDate": "2026-12-20",
  "status": "open",
  "completedAt": null,
  "createdAt": "2026-12-17T09:00:00.000Z",
  "updatedAt": "2026-12-17T09:00:00.000Z"
}
```

`status` is `"open"` or `"done"`; `completedAt` is an ISO timestamp when done, otherwise
`null`. Older task documents without those fields parse as `open` / `null`. Updates and
deletes for tasks also run inside Firestore transactions, and malformed task documents fail
loudly with `StoreError` → `500`.

Collection: **`notes`** — one document per sticky note, document id = note id (UUID).

```json
{
  "body": "Ask the landlord about the boiler receipt",
  "tags": ["home", "admin"],
  "createdAt": "2026-12-17T09:00:00.000Z",
  "updatedAt": "2026-12-17T09:00:00.000Z"
}
```

`body` is 1–2000 characters; `tags` uses the same normalized 1–8 tag rules as tasks.
Updates and deletes run inside Firestore transactions, and malformed note documents fail
loudly with `StoreError` → `500`.

Collection: **`sites`** — one document per shortcut site, document id = site id (UUID).

```json
{
  "title": "YouTube",
  "url": "https://youtube.com/",
  "description": "Channels I follow",
  "visits": 3,
  "lastVisitedAt": "2026-12-18T09:00:00.000Z",
  "createdAt": "2026-12-17T09:00:00.000Z",
  "updatedAt": "2026-12-17T09:00:00.000Z"
}
```

Updates and deletes for sites run inside Firestore transactions, and malformed site
documents fail loudly with `StoreError` → `500`. Legacy site documents without `visits` /
`lastVisitedAt` parse as `0` / `null`; visit recording leaves `updatedAt` untouched.

Document: **`settings/workspace`** — one workspace settings document.

```json
{
  "hiddenFeatures": ["tasks"],
  "featureOrder": ["home", "people", "tasks", "notes", "calendar"],
  "updatedAt": "2026-12-17T10:00:00.000Z"
}
```

`hiddenFeatures` may be empty. `featureOrder` was added later; documents without it read
back with the default order `["home", "people", "tasks", "notes", "calendar"]`, and a partial
order has any missing features appended in that default order. There is no document until
settings are first saved, and a missing document is treated as "nothing hidden, default
order". Unknown or malformed values fail loudly with `StoreError` → `500`.

### Rules

`firestore.rules` denies all direct client reads and writes. The Next.js server uses the
Admin SDK, which bypasses these rules and is the only path to the data:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

Publish them with:

```bash
npx firebase-tools deploy --only firestore:rules --project los4-99971
```

Because direct client access is denied, expose the app only through the password-gated
Vercel deployment and keep the service account key in Vercel environment variables.

## Project layout

```
.opencode/skills/vercel/            Combined Vercel skill + bundled UI/React references
src/
  app/
    page.tsx                       Home dashboard - top shortcuts, today's tasks, week (server component)
    shortcuts/page.tsx             Shortcuts manager (server component)
    people/page.tsx                People roster (server component)
    people/[id]/page.tsx           Person detail + evaluation (server component)
    tasks/page.tsx                 Tasks inbox (server component)
    notes/page.tsx                 Sticky notes board (server component)
    calendar/page.tsx              Calendar month view (server component)
    settings/page.tsx              Settings page (server component)
    login/page.tsx                 Password sign-in page (server component)
    api/people/...                 People route handlers (REST, auth-wrapped)
    api/sites/...                  Sites route handlers (REST, including visit recording)
    api/tasks/...                  Tasks route handlers (REST)
    api/notes/...                  Sticky notes route handlers (REST)
    api/settings/route.ts          Settings route handlers (REST)
    api/auth/login/route.ts        Password login -> signed session cookie
    api/auth/logout/route.ts       Clears the session cookie
  proxy.ts                         Next.js 16 request gate: redirects pages, 401s APIs
  components/                      Client UI (home dashboard, shortcuts, roster, detail, rubric form, task inbox, sticky notes, calendar, settings, login form)
  lib/
    auth/config.ts                 Single-user auth env resolution (fails closed in production)
    auth/session.ts                HMAC session tokens, password check, cookie serialization
    auth/guard.ts                  Server-side API auth check + withApiAuth wrapper
    auth/throttle.ts               In-memory login attempt throttle
    auth/next-path.ts              Safe post-login redirect path sanitizer
    firebase/admin.ts              Firebase Admin app + service account credential loader
    firebase/firestore.ts          Firestore adapter (Admin in production, web fallback in dev)
    firebase/config.ts             Legacy web SDK config (non-production fallback only)
    firebase/client.ts             Web SDK app + Firestore singletons (dev fallback)
    git-commit.ts                  Current git branch and commit hash for the sidebar footer
    domain/                        Pure rubric math, site/task/note validation, shared tag parsing, calendar grid, home selection, settings, errors
    domain/tags.ts                 Shared tag normalization rules for tasks and sticky notes
    data/people-repository.ts      PeopleRepository contract + StoreError
    data/firestore-people-repository.ts  Firestore implementation + document parsing
    data/people-store.ts           Process-wide people repository resolver
    data/sites-repository.ts       SiteRepository contract
    data/firestore-sites-repository.ts   Firestore implementation + document parsing
    data/sites-store.ts            Process-wide sites repository resolver
    data/tasks-repository.ts       TaskRepository contract
    data/firestore-tasks-repository.ts   Firestore implementation + document parsing
    data/tasks-store.ts            Process-wide task repository resolver
    data/notes-repository.ts       NoteRepository contract
    data/firestore-notes-repository.ts   Firestore implementation + document parsing
    data/notes-store.ts            Process-wide note repository resolver
    data/settings-repository.ts    SettingsRepository contract
    data/firestore-settings-repository.ts Firestore implementation + document parsing
    data/settings-store.ts         Process-wide settings repository resolver
    services/people-service.ts     People use cases over the repository
    services/sites-service.ts      Site use cases over the repository
    services/tasks-service.ts      Task use cases over the repository
    services/notes-service.ts      Sticky note use cases over the repository
    services/settings-service.ts   Settings use cases over the repository
    client/api-client.ts           Shared JSON fetch wrapper + ApiError
    client/people-api.ts           Typed people fetch wrappers
    client/sites-api.ts            Typed sites fetch wrappers
    client/tasks-api.ts            Typed task fetch wrappers
    client/notes-api.ts            Typed sticky notes fetch wrappers
    client/settings-api.ts         Typed settings fetch wrapper
    http/api.ts                    JSON body parsing + error-to-response mapping
    format.ts                      Display formatting helpers
  test/support/                    In-memory repositories for tests
firestore.rules                    Deny-all client rules; server accesses data via Admin SDK
firebase.json                      Firestore rules/indexes config for the Firebase CLI
```

## Commands

```bash
npm run dev        # start dev server
npm run build      # production build
npm run start      # serve production build
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # Vitest (unit + service + API handler + component tests)
npm run test:watch # Vitest in watch mode
```

## Testing

- `src/lib/domain/*.test.ts` — rubric math, thresholds, guardrails, site, task, and
  sticky-note validation, shared tag rules, calendar grid/date/week helpers, home
  top-shortcut and today-task selectors, and settings validation.
- `src/lib/data/firestore-*-repository.test.ts` — repositories + document parsing against
  a mocked Firestore adapter (fake in-memory documents).
- `src/lib/firebase/admin.test.ts`, `src/lib/firebase/firestore.test.ts` — service account
  env parsing and Admin/fallback Firestore adapter behavior.
- `src/lib/auth/*.test.ts`, `src/proxy.test.ts`, `src/app/api/auth/**/route.test.ts` —
  auth config, session tokens, throttle, guard, login/logout routes, and proxy gating.
- `src/lib/services/*-service.test.ts` — people, site, task, sticky-note, and settings use
  cases against in-memory repositories.
- `src/app/api/**/api.test.ts` — route handlers (status codes, error envelopes).
- `src/components/*.test.tsx` — home dashboard (top shortcuts, today's tasks, week strip,
  empty states, tracked opens), tracked shortcut links, shortcut sites add/search/remove,
  roster
  add/search/validation, the full evaluation flow (live preview, autosave, clear, bandwidth
  guardrail, edit, remove), the task inbox (add, validation, status completion and filters,
  search, remove), sticky notes (add, inline edit, remove, search, validation), the
  calendar month grid/day agenda, login form, and settings/sidebar/archive banner behavior.
- `src/lib/format.test.ts`, `src/lib/firebase/config.test.ts` — formatting and config.
- `src/app/design.test.ts` — visual identity, responsive breakpoints, skip link, touch and
  typography safeguards, and confirmation dialog styles.
