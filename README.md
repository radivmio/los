# LifeOS

A personal operating system built with Next.js (App Router), React, and TypeScript, backed
by Firebase Firestore.

## Feature 1 — People & Role-Fit Evaluation

Add the people in your life with a **name** and **role**, then evaluate them against the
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

### Using the app

```bash
npm install
npm run dev
```

Open http://localhost:3000.

- `/` — roster: add a person (name + role), search/filter, see evaluation summaries.
- `/people/[id]` — edit or remove a person, score the 10 metrics (1–5), record best skill
  and notes, and watch the live preview of the suggested role. Once all 10 metrics are
  scored, every change saves automatically after a short pause (no Save button); the
  evaluation can still be cleared.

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

### Rules

`firestore.rules` opens only the `people` collection (single-user project, no Auth):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /people/{personId} {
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

Anyone with the app URL can read and write `people` until stronger rules (e.g. App Check or
Auth) are added.

## Project layout

```
src/
  app/
    page.tsx                       People roster (server component)
    people/[id]/page.tsx           Person detail + evaluation (server component)
    api/people/...                 Route handlers (REST)
  components/                      Client UI (roster, detail, rubric form, assessment panel)
  lib/
    firebase/config.ts             Firebase web config (with env overrides)
    firebase/client.ts             App + Firestore singletons
    domain/                        Pure rubric math, validation, error types
    data/people-repository.ts      PeopleRepository contract + StoreError
    data/firestore-people-repository.ts  Firestore implementation + document parsing
    data/people-store.ts           Process-wide repository resolver
    services/people-service.ts     Use cases over the repository
    client/people-api.ts           Typed fetch wrapper for client components
    http/api.ts                    JSON body parsing + error-to-response mapping
    format.ts                      Display formatting helpers
  test/support/                    In-memory repository for tests
firestore.rules                    Open rules for the people collection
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

- `src/lib/domain/*.test.ts` — rubric math, thresholds, guardrails, validation.
- `src/lib/data/firestore-people-repository.test.ts` — repository + document parsing against
  a mocked Firestore SDK (fake in-memory documents).
- `src/lib/services/people-service.test.ts` — use cases against an in-memory repository.
- `src/app/api/people/api.test.ts` — route handlers (status codes, error envelopes).
- `src/components/*.test.tsx` — roster add/search/validation and the full evaluation flow
  (live preview, autosave, clear, bandwidth guardrail, edit, remove).
- `src/lib/format.test.ts`, `src/lib/firebase/config.test.ts` — formatting and config.
