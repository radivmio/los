# LifeOS

A personal operating system built with Next.js (App Router), React, and TypeScript.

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
  and notes, watch the live preview of the suggested role, save or clear the evaluation.

Data is stored as JSON in `data/people.json` (git-ignored). Override the location with the
`LIFEOS_DATA_DIR` environment variable. Writes are atomic and serialized in-process.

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

## Project layout

```
src/
  app/
    page.tsx                       People roster (server component)
    people/[id]/page.tsx           Person detail + evaluation (server component)
    api/people/...                 Route handlers (REST)
  components/                      Client UI (roster, detail, rubric form, assessment panel)
  lib/
    domain/                        Pure rubric math, validation, error types
    data/people-store.ts           JSON file repository (atomic writes + lock)
    services/people-service.ts     Use cases over the store
    client/people-api.ts           Typed fetch wrapper for client components
    http/api.ts                    JSON body parsing + error-to-response mapping
    format.ts                      Display formatting helpers
data/                              Local JSON data (git-ignored)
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
- `src/lib/services/people-service.test.ts` — persistence, CRUD, concurrency, corruption.
- `src/app/api/people/api.test.ts` — route handlers (status codes, error envelopes).
- `src/components/*.test.tsx` — roster add/search/validation and the full evaluation flow
  (live preview, save, discard, clear, bandwidth guardrail, edit, remove).
- `src/lib/format.test.ts` — formatting helpers.
