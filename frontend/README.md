# Frontend — BikeShare Distributed Query Engine

Owner: **Sang** (`feature/frontend-testing`). React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui-style primitives.

This dashboard is the operator view of the P2P query engine. It never talks to
Oracle directly: it calls the **global API** (`/explain`, `/query`, `/benchmark`)
of the Site that coordinates the query, and reads metadata from `/schema` and
`/fragments`.

## What is implemented (Phase 2: S01–S03)

| Task | Delivered |
| --- | --- |
| **S01** | React/Vite scaffold, 3-Site status bar, SQL editor, **Explain / Run / Benchmark**, coordinator Site selector, API URL per Site, loading/error states |
| **S02** | Global schema panel, fragmentation metadata panel, result grid, **four planner trees** (`initial_tree`, `initial_optimized_tree`, `localized_tree`, `optimized_tree`) with pruned-fragment highlighting, execution plan, metrics, baseline vs optimized benchmark |
| **S03** | Contract test cases, mock fixtures, mock API client, 110 unit/contract tests covering formatting, tree helpers, API errors, mock engine, tables, trees, benchmark and App flows |

## Quick start

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
npm test             # 110 tests
npm run typecheck    # tsc --noEmit
npm run build        # production bundle in dist/
```

The app runs against the **mock client** by default (`VITE_USE_MOCK` unset), so
the UI works before the backend exists.

## Configuration

Copy `.env.example` to `.env` (never commit `.env`):

| Variable | Purpose |
| --- | --- |
| `VITE_USE_MOCK` | `true`/unset = mock fixtures; `false` = real backend |
| `VITE_API_URL_1/2/3` | Coordinator URL of each Site (Phase 4) |
| `VITE_DEFAULT_SITE` | Initial coordinator (1, 2 or 3) |
| `VITE_DEFAULT_SQL` | Initial text in the SQL editor |

With `VITE_USE_MOCK=false`, choosing Site *n* sends requests to
`VITE_API_URL_n`. The header shows a **Mock data** badge whenever the mock
client is active.

## Layout

```
src/
  App.tsx                 coordinator shell: sites, editor, tabs
  lib/
    types.ts              contract types (mirrors docs/api-contract.md)
    api.ts                fetch client, URL resolution, error normalization
    mock-api.ts           in-memory engine for the 4 logical tables
    query-trees.ts        tree walk / prune detection / stats
    format.ts             bytes, durations, numbers, NULL cells
  mocks/fixtures.ts       mock JSON matching the contract + data schema
  hooks/useApiData.ts     /sites, /schema, /fragments loaders
  components/
    layout/               header + 3-Site status bar
    query/                SQL editor, actions, result table, metrics,
                          benchmark, execution plan
    tree/                 recursive tree node + 4-stage panel
    metadata/             schema + fragments panels
    ui/                   shadcn-style primitives
tests (repo root)
  integration/            SQL contract cases + real-API runner
  benchmark/              benchmark query set + runner
```

## Contract rules honoured by the UI

- JSON dates stay ISO 8601 strings; SQL `NULL` renders in italic and is never
  confused with the string `"NULL"`.
- Errors use `{"error":{"code","message","details"}}`; the UI shows `code` and
  HTTP status without stack traces or secrets.
- A distributed query that fails at a required Site shows an error, never a
  partial result presented as success.
- Mock metrics are labelled **Mock data** and must not be used in the report;
  benchmark numbers must come from real runs (`project_rules.md`).

## Next phases

- **Phase 4:** set `VITE_USE_MOCK=false`, point `VITE_API_URL_*` at each Site,
  replace mock verification with real API verification.
- **Phase 5/6:** use `tests/integration/run.mjs` and
  `tests/benchmark/run.mjs` against the three Site backends, capture
  screenshots/logs, and write the testing section of the report.
