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
- **Projects** - up to four projects sorted active first, then soonest due date, using
  the same shared project cards as `/projects`, with an empty state and a link to the rest.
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
or tag, and removed once handled. The task list also includes every project task as a
read-only card with a link back to its project (`/projects/:id`), its project name, and
each assignment's person and role; project tasks never show inbox actions.

Tasks also carry a **status**: `open` or `done`. Each task card has a checkbox to mark it
done or reopen it; done tasks are styled with a struck-through title and a Done chip, and
the `completedAt` timestamp is set on open -> done and cleared on done -> open. Status
filter tabs (**All / Open / Done / Delegated**) show counts and combine with the search box.
**All / Open / Done** cover both inbox and delegated tasks, **Delegated** shows only project
tasks, and the summary counts, time total, and distinct tags include both sources. Tasks
created before status existed are treated as `open`.

Each inbox task card has **Delegate** and **Remove** actions (no inline edit form). Delegate
opens a dialog where you choose a project and one or more people; each selected person is
bound to the role they hold on that project (or left without a role), then the task moves
onto the project and leaves the inbox. Successful task mutations refresh the route cache so
delegated project tasks appear without a manual reload.

## Feature 4 — Settings (Reorder / Hide Features)

`/settings` lists every feature (`home` → displayed as **Home**, `shortcuts`, `people`,
`tasks`, `projects`, `notes` → displayed as **Sticky notes**, and `calendar`) with a
**Visible / Archived** status, **Archive** / **Restore** buttons, and drag handles to set
the sidebar order.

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

`/calendar` is a month view that places your inbox tasks and delegated project tasks on their
due dates.

- Fixed 6-week Sunday-first grid with previous/next month navigation and a **Today**
  button; today and the selected day are highlighted.
- Each day cell shows up to three entries (tinted by energy level, struck through when
  done) with a "+N more" hint. Delegated project tasks are marked with a dashed accent
  border and a small **Delegated** badge.
- Clicking a day opens an agenda panel with the full list: title, an **Open** or **Done**
  status chip for every entry, source badge, tags, time needed, energy needed, and a link
  back to Tasks. Delegated project tasks show a combined **Delegated · project** chip and
  an **Open project** link to `/projects/:id` instead.
- Calendar entries are built from a source-agnostic `CalendarEntry` shape
  (`src/lib/domain/calendar.ts`): `taskEntries` maps inbox tasks and
  `projectTaskCalendarEntries` maps delegated project tasks, so the grid, counts, and day
  panel treat both sources together.
- Calendar reads tasks and projects through their existing services on the server; no new
  Firestore collection or API route is needed. Calendar can be archived from Settings like
  any other feature.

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
Creating, updating, and removing a note calls `router.refresh()` so the cached `/notes`
route reloads fresh Firestore data after navigating away and returning.

## Feature 7 — Projects (Roles, People, Tasks & Calendar)

`/projects` gives every project its own page with roles (assigned to people from People),
tasks tied to those roles and people, and a calendar showing the project's tasks by due
date.

- **Project** — name (up to 100 chars), optional description (up to 1000), status (`active`,
  `paused`, or `completed`), start date, and due date (on or after the start date). The
  project list sorts active first, then soonest due date, then name, and shows role count,
  distinct people count, done/total tasks, and a progress bar. The Home dashboard reuses
  the same project cards in a Projects panel capped at four projects.
- **Roles** — titled seats on the project with optional notes and any number of assigned
  people (`personIds`; legacy `personId` mirrors the first holder). Titles are unique per
  project (case-insensitive). Removing a role clears any matching `roleId` on task
  assignments while keeping each task's assigned people.
- **Project tasks** — title, tags, time needed, energy needed, due date, status
  (`open`/`done`), and one or more person/role assignments. The primary assignment lives in
  `roleId`/`assigneeId`; additional people are stored in `extraAssignments`. The panel
  filters by status, shows every assignee with their read-only role chip, rebinds an
  assignment to the first role the new person holds when the person changes, sets/clears
  `completedAt` on done/open, and confirms removals. Inbox tasks are moved onto a project with the **Delegate** dialog:
  `POST /api/projects/:id/tasks` accepts `fromTaskId`, keeps the task's id and `createdAt`,
  removes it from Inbox in the same move, and accepts either legacy `roleId`/`assigneeId`
  (+ optional `extraAssignments`) or an `assignees` list that normalizes the first entry to
  primary and the rest to `extraAssignments`. Role task counts include every assignment.
- **Roles and people** — add/edit role forms use a checkbox people picker so multiple
  people can hold the same role. Each role card lists everyone assigned to it once with
  their People role and marks people no longer in People; the panel meta counts distinct
  assigned people. The Delegate dialog shows every role a person holds and binds each
  delegated assignment to the first held role. In the task panel, adding a person selects
  the first role they hold and changing the person rebinds to the first role the new person
  holds; role badges on task cards are read-only. The Tasks page lists all project tasks
  under the **Delegated** filter as read-only cards, and the main `/calendar` shows them
  on their due dates marked as delegated with a link to their project.
- **Project calendar** — reuses the shared calendar grid/agenda domain helpers and shows
  the project's tasks on their due dates with day selection and month navigation; the
  day agenda shows each task's Open/Done status and lists all role titles and assignees.
- Roles and tasks are stored embedded in the project document and mutated through nested
  API routes, each returning the updated project. Projects is registered as a feature in
  Settings (default order: Home, Shortcuts, People, Tasks, Projects, Sticky notes,
  Calendar) and can be archived/restored like the others.

### Using the app

```bash
npm install
npm run dev
```

Open http://localhost:3000.

- `/` - Home dashboard: top-used shortcuts, projects, tasks due today, and this week's
  calendar.
- `/shortcuts` — Shortcuts manager: list sorted by visits; add, search, open, and remove links.
- `/people` — roster: add a person (name + role), search/filter, see evaluation summaries.
- `/people/[id]` — edit or remove a person, score the 10 metrics (1–5), record best skill
  and notes, and watch the live preview of the suggested role. Once all 10 metrics are
  scored, every change saves automatically after a short pause (no Save button); the
  evaluation can still be cleared.
- `/tasks` - task inbox and delegated project tasks: capture a task with title, tags, time
  needed, energy needed, and due date; delegate it to a project with one or more people,
  mark inbox tasks done/open, filter by status or **Delegated**, search, and remove tasks.
- `/notes` — sticky notes board: add, search, edit inline, and remove notes with the same
  tag rules as tasks; notes are sorted newest first.
- `/projects` — projects list: start a project and search your projects.
- `/projects/[id]` — project page: edit/remove the project, manage roles and assigned
  people, add/toggle/assign/remove project tasks, and browse the project calendar.
- `/calendar` — month calendar showing inbox tasks and delegated project tasks on their
  due dates (delegated ones marked and linked to their project), with a selected-day
  agenda.
- `/settings` — workspace settings: reorder features in the sidebar, and archive or
  restore Home, Shortcuts, People, Tasks, Projects, Sticky notes, and Calendar.

The sidebar footer shows the running app version from `package.json` (resolved server-side
in the root layout).

Route navigation is tuned for instant feedback: every route has a `loading.tsx` skeleton,
sidebar links prefetch their destination, visited routes stay cached client-side for a
short window (`experimental.staleTimes`), and a short opacity fade plays on each route change.
Sticky-note and task mutations call `router.refresh()` so the cached route payload is
refreshed and changes remain visible after navigating away and back.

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
| `PUT` | `/api/settings` | Save `{ hiddenFeatures: ("home" \| "shortcuts" \| "people" \| "tasks" \| "projects" \| "notes" \| "calendar")[], featureOrder?: (...)[] }` |
| `GET` | `/api/projects` | List projects (active first, then due date, then name) |
| `POST` | `/api/projects` | Create a project `{ name, description?, status?, startDate, dueDate }` |
| `GET` | `/api/projects/:id` | Fetch one project with roles and tasks |
| `PATCH` | `/api/projects/:id` | Update project details |
| `DELETE` | `/api/projects/:id` | Remove a project |
| `POST` | `/api/projects/:id/roles` | Add a role `{ title, notes?, personIds? }` (legacy `personId?` accepted; `personId` mirrors the first holder) |
| `PATCH` | `/api/projects/:id/roles/:roleId` | Update a role `{ title, notes?, personIds? }` (legacy `personId?` accepted) |
| `DELETE` | `/api/projects/:id/roles/:roleId` | Remove a role (tasks keep `assigneeId`) |
| `POST` | `/api/projects/:id/tasks` | Add a project task `{ title, tags, timeMinutes, energy, dueDate, status?, roleId?, assigneeId? }` |
| `PATCH` | `/api/projects/:id/tasks/:taskId` | Update a project task |
| `DELETE` | `/api/projects/:id/tasks/:taskId` | Remove a project task |

Validation failures return `400` with `{ error: { code, message, fields } }`; unknown ids
return `404` with `{ error: { code: "NOT_FOUND", message } }`.

## Firebase / Firestore

The app is connected to Firebase project **`los4-99971`** using the Firebase web SDK. The
config lives in `src/lib/firebase/config.ts`; each field can be overridden at build time
with the matching `NEXT_PUBLIC_FIREBASE_*` variable (see `.env.example`). The
`measurementId` is present for Analytics, but Analytics is not initialized (only Firestore
is used).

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

Collection: **`projects`** — one document per project, document id = project id (UUID),
with roles and tasks embedded as arrays.

```json
{
  "name": "Website relaunch",
  "description": "New marketing site",
  "status": "active",
  "startDate": "2026-12-01",
  "dueDate": "2026-12-31",
  "roles": [
    {
      "id": "role-uuid", "title": "Project lead", "notes": "Runs the plan",
      "personId": "person-uuid", "personIds": ["person-uuid", "person-uuid-2"]
    }
  ],
  "tasks": [
    {
      "id": "task-uuid", "title": "Draft plan", "tags": ["launch"], "timeMinutes": 45,
      "energy": "high", "dueDate": "2026-12-20", "status": "open", "completedAt": null,
      "roleId": "role-uuid", "assigneeId": "person-uuid",
      "createdAt": "2026-12-17T09:00:00.000Z", "updatedAt": "2026-12-17T09:00:00.000Z"
    }
  ],
  "createdAt": "2026-12-17T09:00:00.000Z",
  "updatedAt": "2026-12-17T09:00:00.000Z"
}
```

`status` is `"active"`, `"paused"`, or `"completed"`. Role `personIds`, task `roleId`, and
task `assigneeId` are validated against People and the project's roles before writes. Role
documents written by the app store both `personIds` and a legacy `personId` mirror
(`personIds[0] ?? null`); older documents with only `personId` are normalized when read,
and malformed role documents fail loudly with `StoreError`. Updates and deletes run inside
Firestore transactions, and malformed project documents fail loudly with `StoreError` →
`500`.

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
  "featureOrder": ["home", "shortcuts", "people", "tasks", "projects", "notes", "calendar"],
  "updatedAt": "2026-12-17T10:00:00.000Z"
}
```

`hiddenFeatures` may be empty. `featureOrder` was added later; documents without it read
back with the default order `["home", "shortcuts", "people", "tasks", "projects", "notes",
"calendar"]`, and a partial order has any missing features appended in that default order.
There is no document until settings are first saved, and a missing document is treated as
"nothing hidden, default order". Unknown or malformed values fail loudly with `StoreError`
→ `500`.

### Rules

`firestore.rules` opens the `people`, `tasks`, `notes`, `settings`, `sites`, and `projects`
collections (single-user project, no Auth), while leaving every other path denied:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /people/{personId} {
      allow read, write: if true;
    }
    match /tasks/{taskId} {
      allow read, write: if true;
    }
    match /notes/{noteId} {
      allow read, write: if true;
    }
    match /settings/{docId} {
      allow read, write: if true;
    }
    match /sites/{siteId} {
      allow read, write: if true;
    }
    match /projects/{projectId} {
      allow read, write: if true;
    }
  }
}
```

Publish them from the Firebase console (Firestore → Rules → paste → Publish), or with the
Firebase CLI from the repo root:

```bash
firebase deploy --only firestore:rules --project los4-99971
```

Anyone with the app URL can read and write `people`, `tasks`, `notes`, `settings`,
`sites`, and `projects` until stronger rules (e.g. App Check or Auth) are added.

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
    api/people/...                 People route handlers (REST)
    api/sites/...                  Sites route handlers (REST, including visit recording)
    api/tasks/...                  Tasks route handlers (REST)
    api/notes/...                  Sticky notes route handlers (REST)
    api/settings/route.ts          Settings route handlers (REST)
  components/                      Client UI (home dashboard, shortcuts, roster, detail, rubric form, task inbox, sticky notes, calendar, settings)
  lib/
    firebase/config.ts             Firebase web config (with env overrides)
    firebase/client.ts             App + Firestore singletons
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
firestore.rules                    Open rules for people, sites, tasks, notes, and settings collections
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
  a mocked Firestore SDK (fake in-memory documents).
- `src/lib/services/*-service.test.ts` — people, site, task, sticky-note, and settings use
  cases against in-memory repositories.
- `src/app/api/**/api.test.ts` — route handlers (status codes, error envelopes).
- `src/components/*.test.tsx` — home dashboard (top shortcuts, today's tasks, week strip,
  empty states, tracked opens), tracked shortcut links, shortcut sites add/search/remove,
  roster
  add/search/validation, the full evaluation flow (live preview, autosave, clear, bandwidth
  guardrail, edit, remove), the task inbox (add, validation, status completion and filters,
  search, remove), sticky notes (add, inline edit, remove, search, validation), the
  calendar month grid/day agenda, and settings/sidebar/archive banner behavior.
- `src/lib/format.test.ts`, `src/lib/firebase/config.test.ts` — formatting and config.
- `src/app/design.test.ts` — visual identity, responsive breakpoints, skip link, touch and
  typography safeguards, and confirmation dialog styles.

## Updates and releases

The desktop app updates itself with `electron-updater`; the browser build keeps a
GitHub release check served by the local Next server.

- **Packaged desktop app** — `electron/main.ts` starts `electron-updater` against the
  GitHub release feed configured in `build.publish` (`radivmio/los`). It checks 5
  seconds after launch and every 6 hours, downloads a newer release in the
  background, and broadcasts state to Settings → Updates through the sandboxed
  preload bridge. When the download finishes, **Restart and install** runs the
  installer and reopens the new build. Download and install use the `latest.yml`
  asset that `electron-builder` writes on publish (upload it along with the
  installer for manual releases).
- **Web / unpackaged fallback** — `GET /api/updates` calls
  `https://api.github.com/repos/<repo>/releases/latest`, compares the tag with
  `package.json` `version` (semver, `v` prefix optional), caches a successful
  answer for 5 minutes, and never throws on GitHub errors. Override the repository
  with `LIFEOS_UPDATE_REPO=owner/repo`; set `GITHUB_TOKEN` to raise GitHub's 60
  req/h rate limit or read a private repository.
- Responses: `update-available` (release notes + `releaseUrl`), `up-to-date`,
  `no-release` (404 or tag is not a version), or `error` (message explains
  offline/timeout/rate limit). Every response carries `currentVersion` and
  `checkedAt`.

### Cutting a release

1. Bump `version` in `package.json` (e.g. `0.2.0`), commit, and push `main`.
2. Build and publish from Windows with a GitHub token that has `repo` scope:

   ```powershell
   $env:GH_TOKEN = "<token>"
   npm run electron:publish
   ```

   `electron-builder` creates the GitHub Release tagged `v<version>` (publish
   config lives under `build.publish` in `package.json`) and uploads the
   installer, `latest.yml`, and blockmap.
3. Manual route: tag `v<version>` and run `npm run electron:package`. Create the
   GitHub release with that tag and attach `LifeOS Setup <version>.exe` under the
   hyphenated filename `latest.yml` expects (`path:` line inside it), plus
   `latest.yml` and the `.blockmap`. Drafts and non-version tags are ignored.
4. Installed apps download the release in the background and offer **Restart and
   install** in Settings → Updates. Browsers show **Update available** with a link
   to the release page.
