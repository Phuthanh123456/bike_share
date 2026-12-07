# Integration tests — Sang

Owner: **Sang** (`feature/frontend-testing`).

## Two layers

1. **Contract layer (runs today, no backend):**
   `frontend/src/mocks/contract.test.ts` executes every case in
   `test-cases.json` against the mock client and asserts the documented shape:
   columns, row counts, `sites_accessed`, prune markers, error codes and status.

   ```bash
   cd frontend
   npm test
   ```

2. **Real-API layer (Phase 4):** `run.mjs` posts each case to a live
   coordinator and checks the same expectations.

   ```bash
   node tests/integration/run.mjs http://127.0.0.1:8000
   # or
   BIKE_API_URL=http://127.0.0.1:8000 node tests/integration/run.mjs
   ```

   Run it once per coordinator Site (1, 2, 3) because every Site must be able to
   coordinate. Exit code is non-zero on any failure.

## Case format

```json
{
  "id": "station-san-jose",
  "sql": "SELECT city FROM STATION WHERE city = 'San Jose'",
  "expect": {
    "status": "ok",
    "columns": ["CITY"],
    "sites": [2],
    "rowsMatch": { "CITY": "San Jose" }
  }
}
```

Error expectations use `{"status":"error","code":"UNKNOWN_TABLE","httpStatus":422}`.

## Rules

- Expected results come from the contract and the dataset, not from whatever the
  implementation happens to return.
- Never accept a partial distributed result as success: a required Site failure
  must surface `SITE_UNAVAILABLE` / `QUERY_EXECUTION_FAILED`.
- Keep `TRIP` semantics: A/B is joined inside a Site; `end_station_id` must not
  prune a Site.
